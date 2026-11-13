import { PDFArray, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFStream } from 'pdf-lib'

const SUBTYPE = PDFName.of('Subtype')
const IMAGE = PDFName.of('Image')
const FILTER = PDFName.of('Filter')
const WIDTH = PDFName.of('Width')
const HEIGHT = PDFName.of('Height')
const BITS_PER_COMPONENT = PDFName.of('BitsPerComponent')
const COLOR_SPACE = PDFName.of('ColorSpace')

const FILTER_ALIASES: Record<string, string> = {
  AHx: 'ASCIIHexDecode',
  A85: 'ASCII85Decode',
  CCF: 'CCITTFaxDecode',
  DCT: 'DCTDecode',
  Fl: 'FlateDecode',
  LZW: 'LZWDecode',
  RL: 'RunLengthDecode'
}

export interface PdfImageInventoryItem {
  objectRef: string
  format: string
  filters: string[]
  width: number | null
  height: number | null
  bitsPerComponent: number | null
  colorSpace: string | null
  sizeBytes: number
  canvasCandidate: boolean
  reason: string
}

export interface PdfImageProgress {
  imageNumber: number
  imageCount: number
}

export interface PdfImagesCompressionResult {
  pdfBytes: Uint8Array
  imageCount: number
  compressedImageCount: number
  ignoredImageCount: number
  originalImageBytes: number
  compressedImageBytes: number
}

export interface EncodedPdfImage {
  jpeg: Uint8Array
  width: number
  height: number
}

type EncodeImage = (imageBytes: Uint8Array) => Promise<EncodedPdfImage>

function normalizedFilterName(name: string): string {
  const decodedName = name.replace(/^\/+/, '')
  return FILTER_ALIASES[decodedName] ?? decodedName
}

function imageFilters(dict: PDFStream['dict']): string[] {
  const filter = dict.lookup(FILTER)
  if (filter instanceof PDFName) {
    const singleFilter = filter
    return [normalizedFilterName(singleFilter.asString())]
  }

  if (filter instanceof PDFArray) {
    return Array.from({ length: filter.size() }, (_, index) => {
      const filterName = filter.lookup(index)
      return filterName instanceof PDFName
        ? normalizedFilterName(filterName.asString())
        : '<unknown>'
    })
  }

  return filter === undefined ? [] : ['<unknown>']
}

function numberValue(dict: PDFStream['dict'], key: PDFName): number | null {
  const value = dict.lookup(key)
  return value instanceof PDFNumber ? value.asNumber() : null
}

function formatFor(filters: string[]): string {
  if (filters.length > 1) {
    return `Filter chain (${filters.join(' → ')})`
  }

  switch (filters[0]) {
    case 'DCTDecode':
      return 'JPEG (DCTDecode)'
    case 'JPXDecode':
      return 'JPEG 2000 (JPXDecode)'
    case 'CCITTFaxDecode':
      return 'CCITT fax (CCITTFaxDecode)'
    case 'JBIG2Decode':
      return 'JBIG2 (JBIG2Decode)'
    case 'FlateDecode':
      return 'FlateDecode (raw samples)'
    case 'LZWDecode':
      return 'LZWDecode'
    case 'RunLengthDecode':
      return 'RunLengthDecode'
    case undefined:
      return 'Unfiltered data'
    default:
      return `${filters[0]} (unclassified)`
  }
}

function canvasEligibility(
  dict: PDFStream['dict'],
  filters: string[],
  bitsPerComponent: number | null,
  colorSpace: string | null
): { eligible: boolean; reason: string } {
  if (filters.length !== 1 || filters[0] !== 'DCTDecode') {
    return { eligible: false, reason: 'Only a single DCTDecode JPEG filter is a candidate.' }
  }
  if (bitsPerComponent !== 8) {
    return { eligible: false, reason: 'The image is not 8-bit per component.' }
  }
  if (colorSpace !== 'DeviceRGB' && colorSpace !== 'DeviceGray') {
    return { eligible: false, reason: 'The color space is not a simple DeviceRGB or DeviceGray.' }
  }
  if (dict.has(PDFName.of('SMask')) || dict.has(PDFName.of('Mask'))) {
    return { eligible: false, reason: 'The image uses a mask or soft mask.' }
  }
  if (dict.has(PDFName.of('Decode')) || dict.has(PDFName.of('DecodeParms'))) {
    return { eligible: false, reason: 'The image has decode settings that need special handling.' }
  }

  return { eligible: true, reason: 'Single-filter JPEG suitable for a Chromium canvas check.' }
}

function inspectDocumentImages(document: PDFDocument): PdfImageInventoryItem[] {
  const images: PdfImageInventoryItem[] = []

  for (const [ref, object] of document.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFStream)) {
      continue
    }

    const subtype = object.dict.lookup(SUBTYPE)
    if (!(subtype instanceof PDFName) || subtype.asString() !== IMAGE.asString()) {
      continue
    }

    const filters = imageFilters(object.dict)
    const width = numberValue(object.dict, WIDTH)
    const height = numberValue(object.dict, HEIGHT)
    const bitsPerComponent = numberValue(object.dict, BITS_PER_COMPONENT)
    const colorSpaceValue = object.dict.lookup(COLOR_SPACE)
    const colorSpace =
      colorSpaceValue instanceof PDFName ? colorSpaceValue.asString().replace(/^\/+/, '') : null
    const eligibility = canvasEligibility(object.dict, filters, bitsPerComponent, colorSpace)

    images.push({
      objectRef: ref.toString(),
      format: formatFor(filters),
      filters,
      width,
      height,
      bitsPerComponent,
      colorSpace,
      sizeBytes: object.getContentsSize(),
      canvasCandidate: eligibility.eligible,
      reason: eligibility.reason
    })
  }

  return images
}

/** Lists indirect image XObjects and their stored stream sizes without decoding them. */
export async function inspectPdfImages(pdfBytes: Uint8Array): Promise<PdfImageInventoryItem[]> {
  return inspectDocumentImages(await PDFDocument.load(pdfBytes))
}

function assertJpeg(jpegBytes: Uint8Array): void {
  if (
    jpegBytes.byteLength < 4 ||
    jpegBytes[0] !== 0xff ||
    jpegBytes[1] !== 0xd8 ||
    jpegBytes[jpegBytes.length - 2] !== 0xff ||
    jpegBytes[jpegBytes.length - 1] !== 0xd9
  ) {
    throw new Error('Chromium returned invalid JPEG data.')
  }
}

function replaceImageInDocument(
  document: PDFDocument,
  images: PdfImageInventoryItem[],
  objectRef: string,
  jpegBytes: Uint8Array,
  width: number,
  height: number
): void {
  assertJpeg(jpegBytes)

  const image = images.find((candidate) => candidate.objectRef === objectRef)
  if (image === undefined || !image.canvasCandidate) {
    throw new Error('The selected PDF image is not supported for JPEG recompression.')
  }
  if (image.width !== width || image.height !== height) {
    throw new Error('The recompressed image dimensions do not match the PDF image.')
  }

  const entry = document.context
    .enumerateIndirectObjects()
    .find(([ref]) => ref.toString() === objectRef)
  if (entry === undefined || !(entry[1] instanceof PDFRawStream)) {
    throw new Error('The selected PDF image stream could not be found.')
  }

  const [ref, stream] = entry
  const dict = stream.dict.clone(document.context)
  dict.set(FILTER, PDFName.of('DCTDecode'))
  dict.set(COLOR_SPACE, PDFName.of('DeviceRGB'))
  dict.set(BITS_PER_COMPONENT, PDFNumber.of(8))
  dict.delete(PDFName.of('DecodeParms'))
  document.context.assign(ref, PDFRawStream.of(dict, jpegBytes))
}

/** Replaces one supported JPEG XObject stream without changing page content or text objects. */
export async function replacePdfImage(
  pdfBytes: Uint8Array,
  objectRef: string,
  jpegBytes: Uint8Array,
  width: number,
  height: number
): Promise<Uint8Array> {
  const document = await PDFDocument.load(pdfBytes)
  const images = inspectDocumentImages(document)
  replaceImageInDocument(document, images, objectRef, jpegBytes, width, height)
  return document.save()
}

/** Recompresses supported images in one PDF load and leaves all other image streams untouched. */
export async function recompressPdfImages(
  pdfBytes: Uint8Array,
  encodeImage: EncodeImage,
  onProgress: (progress: PdfImageProgress) => void
): Promise<PdfImagesCompressionResult> {
  const document = await PDFDocument.load(pdfBytes)
  const images = inspectDocumentImages(document)
  let compressedImageCount = 0
  let ignoredImageCount = 0
  let originalImageBytes = 0
  let compressedImageBytes = 0

  for (let index = 0; index < images.length; index++) {
    const image = images[index]
    onProgress({ imageNumber: index + 1, imageCount: images.length })

    if (!image.canvasCandidate) {
      ignoredImageCount++
      continue
    }

    const entry = document.context
      .enumerateIndirectObjects()
      .find(([ref]) => ref.toString() === image.objectRef)
    if (entry === undefined || !(entry[1] instanceof PDFRawStream)) {
      throw new Error('The selected PDF image stream could not be found.')
    }

    const encoded = await encodeImage(entry[1].asUint8Array())
    if (encoded.jpeg.byteLength >= image.sizeBytes) {
      continue
    }

    replaceImageInDocument(
      document,
      images,
      image.objectRef,
      encoded.jpeg,
      encoded.width,
      encoded.height
    )
    compressedImageCount++
    originalImageBytes += image.sizeBytes
    compressedImageBytes += encoded.jpeg.byteLength
  }

  return {
    pdfBytes: compressedImageCount === 0 ? pdfBytes : await document.save(),
    imageCount: images.length,
    compressedImageCount,
    ignoredImageCount,
    originalImageBytes,
    compressedImageBytes
  }
}
