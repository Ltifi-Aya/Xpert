import { app, BrowserWindow } from 'electron'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { PDFDocument, PDFName, PDFRawStream, rgb } from 'pdf-lib'
import { inspectPdfImages, recompressPdfImages } from '../../src/main/documents/pdf-images'
import { writeWithoutOverwrite } from '../../src/main/documents/files'
import { openPdfPageRenderer } from '../../src/main/documents/page-renderer'

const JPEG_QUALITY_SOURCE = 0.98
const JPEG_QUALITY_RESULT = 0.18
const IMAGE_SIZE = 256
const TEXT_LABELS = ['Selectable text on page one.', 'Selectable text on page two.']
const UNSUPPORTED_IMAGE_BYTES = new Uint8Array([11, 22, 33, 44, 55])

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) {
    throw new Error(message)
  }
}

async function createPatternPdf(): Promise<Uint8Array> {
  const document = await PDFDocument.create()
  for (const color of [rgb(0.9, 0.2, 0.1), rgb(0.1, 0.2, 0.9)]) {
    const page = document.addPage([IMAGE_SIZE, IMAGE_SIZE])
    page.drawRectangle({
      x: 0,
      y: 0,
      width: IMAGE_SIZE,
      height: IMAGE_SIZE,
      color
    })
    page.drawRectangle({ x: 20, y: 20, width: 120, height: 120, color: rgb(0.1, 0.8, 0.3) })
    page.drawText('Chromium JPEG test', { x: 20, y: 180, size: 20, color: rgb(0.1, 0.2, 0.9) })
  }
  return document.save()
}

async function createPdfWithImages(jpegs: Uint8Array[]): Promise<Uint8Array> {
  const document = await PDFDocument.create()
  for (const [index, jpeg] of jpegs.entries()) {
    const page = document.addPage([400, 500])
    page.drawText(TEXT_LABELS[index], { x: 30, y: 450, size: 14 })
    const image = await document.embedJpg(jpeg)
    page.drawImage(image, { x: 30, y: 70, width: 256, height: 256 })
  }

  const unsupportedDict = document.context.obj({
    Type: 'XObject',
    Subtype: 'Image',
    Width: 12,
    Height: 8,
    BitsPerComponent: 1,
    ColorSpace: 'DeviceGray',
    Filter: 'JPXDecode'
  })
  document.context.register(PDFRawStream.of(unsupportedDict, UNSUPPORTED_IMAGE_BYTES))
  return document.save()
}

async function extractPageText(pdfBytes: Uint8Array): Promise<string[]> {
  const document = await getDocument({ data: pdfBytes.slice() }).promise
  try {
    const pages: string[] = []
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      const page = await document.getPage(pageNumber)
      const content = await page.getTextContent()
      pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '))
    }
    return pages
  } finally {
    await document.cleanup()
  }
}

async function extractJpxStream(pdfBytes: Uint8Array): Promise<Uint8Array> {
  const document = await PDFDocument.load(pdfBytes)
  const stream = document.context.enumerateIndirectObjects().find(([, object]) => {
    if (!(object instanceof PDFRawStream)) {
      return false
    }
    const filter = object.dict.lookup(PDFName.of('Filter'))
    return filter instanceof PDFName && filter.asString() === '/JPXDecode'
  })
  assert(
    stream !== undefined && stream[1] instanceof PDFRawStream,
    'The fixture must contain JPX data.'
  )
  return stream[1].getContents().slice()
}

async function runSmokeTest(): Promise<void> {
  console.log('Preparing multi-image test.')
  const testFolder = await mkdtemp(join(tmpdir(), 'xpert-standard-image-smoke-'))
  const renderer = await openPdfPageRenderer(await createPatternPdf())
  try {
    console.log('Rendering source images.')
    const sourceJpegs: Uint8Array[] = []
    for (let pageNumber = 1; pageNumber <= renderer.pageCount; pageNumber++) {
      sourceJpegs.push((await renderer.renderPage(pageNumber, 1, JPEG_QUALITY_SOURCE)).jpeg)
    }

    const sourcePdf = await createPdfWithImages(sourceJpegs)
    const sourcePath = join(testFolder, 'source.pdf')
    await writeFile(sourcePath, sourcePdf)
    const originalBytes = await readFile(sourcePath)
    const sourceImages = await inspectPdfImages(sourcePdf)
    assert(
      sourceImages.length === 3,
      'The fixture must contain two JPEGs and one unsupported image.'
    )
    assert(
      sourceImages.filter((image) => image.canvasCandidate).length === 2,
      'Both supported JPEG images must be found.'
    )

    const progress: Array<{ imageNumber: number; imageCount: number }> = []
    const result = await recompressPdfImages(
      sourcePdf,
      async (imageBytes) => renderer.encodeImage(imageBytes, JPEG_QUALITY_RESULT),
      (update) => progress.push(update)
    )
    console.log('Recompressed image objects.')
    assert(result.compressedImageCount === 2, 'Both supported JPEG images must be recompressed.')
    assert(result.ignoredImageCount === 1, 'The unsupported image must be ignored.')
    assert(result.imageCount === 3, 'Progress must include all image XObjects.')
    assert(
      progress.length === 3 &&
        progress.every(
          (update, index) => update.imageNumber === index + 1 && update.imageCount === 3
        ),
      'Image progress must be reported in order.'
    )
    assert(
      result.pdfBytes.byteLength < sourcePdf.byteLength,
      'The PDF containing two recompressed images must be smaller.'
    )

    const outputImages = await inspectPdfImages(result.pdfBytes)
    const outputJpegs = outputImages.filter((image) => image.canvasCandidate)
    assert(outputJpegs.length === 2, 'Both supported JPEG images must remain in the output.')
    assert(
      outputJpegs.every((image) => {
        const source = sourceImages.find((item) => item.objectRef === image.objectRef)
        return source !== undefined && image.sizeBytes < source.sizeBytes
      }),
      'Both JPEG streams must be replaced with smaller streams.'
    )
    const skippedSource = sourceImages.find((image) => image.format === 'JPEG 2000 (JPXDecode)')
    const skippedOutput = outputImages.find((image) => image.format === 'JPEG 2000 (JPXDecode)')
    assert(
      skippedSource !== undefined &&
        skippedOutput !== undefined &&
        skippedOutput.sizeBytes === skippedSource.sizeBytes,
      'The unsupported image must remain unchanged.'
    )
    assert(
      Buffer.compare(await extractJpxStream(sourcePdf), await extractJpxStream(result.pdfBytes)) ===
        0,
      'The unsupported image bytes must remain exactly unchanged.'
    )

    const outputText = await extractPageText(result.pdfBytes)
    console.log('Extracted output text.')
    assert(
      outputText.length === TEXT_LABELS.length &&
        TEXT_LABELS.every((label, index) => outputText[index].includes(label)),
      'Text on every page must remain extractable and selectable.'
    )

    const outputFolder = join(testFolder, 'output')
    await mkdir(outputFolder)
    const firstOutput = await writeWithoutOverwrite(outputFolder, 'compressed.pdf', result.pdfBytes)
    const reservedContents = new Uint8Array([7, 8, 9])
    await writeFile(join(outputFolder, 'compressed (2).pdf'), reservedContents)
    const secondOutput = await writeWithoutOverwrite(
      outputFolder,
      'compressed.pdf',
      result.pdfBytes
    )
    assert(firstOutput !== secondOutput, 'Repeated output must use a distinct name.')
    const reservedAfter = await readFile(join(outputFolder, 'compressed (2).pdf'))
    assert(
      reservedContents.every((byte, index) => reservedAfter[index] === byte),
      'An existing output file must remain unchanged.'
    )

    assert(
      Buffer.compare(originalBytes, await readFile(sourcePath)) === 0,
      'The original PDF must not be modified.'
    )
    console.log(
      `Recompressed ${result.compressedImageCount} of ${result.imageCount} images; ` +
        `PDF ${sourcePdf.byteLength} -> ${result.pdfBytes.byteLength} bytes; ` +
        `text extracted from ${outputText.length} pages.`
    )
  } finally {
    renderer.close()
    await rm(testFolder, { recursive: true, force: true })
  }
}

app.whenReady().then(async () => {
  const keepAliveWindow = new BrowserWindow({ show: false })
  try {
    await runSmokeTest()
  } catch (error) {
    console.error(error)
    process.exitCode = 1
  } finally {
    keepAliveWindow.destroy()
    app.quit()
  }
})
