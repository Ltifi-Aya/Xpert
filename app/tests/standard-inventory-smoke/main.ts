import { app } from 'electron'
import { readFile } from 'fs/promises'
import { PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFArray } from 'pdf-lib'
import { inspectPdfImages } from '../../src/main/documents/pdf-images'

interface FixtureImage {
  name: string
  filters: string[]
  size: number
  colorSpace?: string
  bitsPerComponent?: number
  masks?: boolean
}

const FIXTURES: FixtureImage[] = [
  { name: 'jpeg', filters: ['DCTDecode'], size: 31, colorSpace: 'DeviceRGB' },
  { name: 'jpeg2000', filters: ['JPXDecode'], size: 23 },
  { name: 'fax', filters: ['CCITTFaxDecode'], size: 19 },
  { name: 'jbig2', filters: ['JBIG2Decode'], size: 17 },
  { name: 'flate', filters: ['FlateDecode'], size: 13 },
  { name: 'filter-chain', filters: ['ASCII85Decode', 'DCTDecode'], size: 11 },
  { name: 'masked-jpeg', filters: ['DCTDecode'], size: 7, colorSpace: 'DeviceGray', masks: true }
]

async function createFixturePdf(): Promise<Uint8Array> {
  const document = await PDFDocument.create()
  document.addPage([200, 200])

  for (const fixture of FIXTURES) {
    const dict = document.context.obj({
      Type: 'XObject',
      Subtype: 'Image',
      Width: 12,
      Height: 8,
      BitsPerComponent: fixture.bitsPerComponent ?? 8,
      ColorSpace: fixture.colorSpace ?? 'DeviceRGB'
    })
    if (fixture.filters.length === 1) {
      dict.set(PDFName.of('Filter'), PDFName.of(fixture.filters[0]))
    } else {
      const filters = PDFArray.withContext(document.context)
      for (const filter of fixture.filters) {
        filters.push(PDFName.of(filter))
      }
      dict.set(PDFName.of('Filter'), filters)
    }
    if (fixture.masks) {
      dict.set(PDFName.of('SMask'), PDFName.of('None'))
    }

    document.context.register(PDFRawStream.of(dict, new Uint8Array(fixture.size)))
  }

  const malformedBitsPerComponent = document.context.obj({
    Type: 'XObject',
    Subtype: 'Image',
    Width: 4,
    Height: 4,
    BitsPerComponent: PDFNumber.of(1),
    ColorSpace: 'DeviceGray',
    Filter: 'DCTDecode'
  })
  document.context.register(PDFRawStream.of(malformedBitsPerComponent, new Uint8Array(5)))

  return document.save()
}

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message)
  }
}

async function runSmokeTest(): Promise<void> {
  const fixtureImages = await inspectPdfImages(await createFixturePdf())
  assert(
    fixtureImages.length === FIXTURES.length + 1,
    'Expected all image XObjects in the fixture.'
  )

  const jpeg = fixtureImages.find(
    (image) => image.format === 'JPEG (DCTDecode)' && image.sizeBytes === 31
  )
  if (jpeg === undefined) {
    throw new Error('The DCTDecode fixture must be reported as a 31-byte JPEG.')
  }
  assert(jpeg.canvasCandidate, 'A plain 8-bit DeviceRGB JPEG should be a canvas candidate.')
  assert(jpeg.width === 12 && jpeg.height === 8, 'Image dimensions must be reported.')

  for (const expected of [
    'JPEG 2000 (JPXDecode)',
    'CCITT fax (CCITTFaxDecode)',
    'JBIG2 (JBIG2Decode)',
    'FlateDecode (raw samples)',
    'Filter chain (ASCII85Decode → DCTDecode)'
  ]) {
    const image = fixtureImages.find((item) => item.format === expected)
    assert(
      image !== undefined && !image.canvasCandidate,
      `${expected} must be listed as unsupported.`
    )
  }
  assert(
    fixtureImages.some((image) => image.sizeBytes === 7 && !image.canvasCandidate),
    'A JPEG with a soft mask must be listed but not marked as a canvas candidate.'
  )
  assert(
    fixtureImages.some((image) => image.bitsPerComponent === 1 && !image.canvasCandidate),
    'A JPEG with an unsupported bit depth must be listed but not marked as a canvas candidate.'
  )

  for (const image of fixtureImages) {
    console.log(
      `${image.objectRef} | ${image.format} | ${image.width}x${image.height} | ` +
        `${image.sizeBytes} bytes | ${image.canvasCandidate ? 'canvas candidate' : image.reason}`
    )
  }

  const inputPath = process.argv
    .slice(2)
    .find((argument) => argument.toLowerCase().endsWith('.pdf'))
  if (inputPath !== undefined) {
    const images = await inspectPdfImages(await readFile(inputPath))
    console.log(`\nInventory for ${inputPath}: ${images.length} indirect image XObject(s).`)
    for (const image of images) {
      console.log(
        `${image.objectRef} | ${image.format} | ${image.width ?? '?'}x${image.height ?? '?'} | ` +
          `${image.sizeBytes} bytes | ${image.canvasCandidate ? 'canvas candidate' : image.reason}`
      )
    }
  }

  console.log(
    `Validated the inventory and classifications for ${fixtureImages.length} test images.`
  )
}

app.whenReady().then(async () => {
  try {
    await runSmokeTest()
  } catch (error) {
    console.error(error)
    process.exitCode = 1
  } finally {
    app.quit()
  }
})
