import { app, BrowserWindow } from 'electron'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { PDFDocument, rgb } from 'pdf-lib'
import type { CompressionProgress } from '../../src/shared/types'
import { compressMaximumDocumentForTests } from '../../src/main/documents/strategies/maximum'

async function createSourcePdf(): Promise<Uint8Array> {
  const source = await PDFDocument.create()
  for (let pageNumber = 0; pageNumber < 2; pageNumber++) {
    const page = source.addPage([612, 792])
    page.drawRectangle({
      x: 0,
      y: 0,
      width: 612,
      height: 792,
      color: rgb(1, 1, 1)
    })
    page.drawText('Maximum compression page ' + (pageNumber + 1), {
      x: 20,
      y: 20,
      size: 12
    })
  }

  const attachment = new Uint8Array(512 * 1024)
  let seed = 41
  for (let index = 0; index < attachment.length; index++) {
    seed = (seed * 16807) % 2147483647
    attachment[index] = seed % 256
  }
  await source.attach(attachment, 'smoke-test.bin')

  return source.save()
}

async function runSmokeTest(): Promise<void> {
  const testFolder = await mkdtemp(join(tmpdir(), 'xpert-maximum-smoke-'))
  try {
    const documentsPath = join(testFolder, 'Documents')
    const outputFolder = join(documentsPath, 'Xpert')
    app.setPath('documents', documentsPath)
    await mkdir(outputFolder, { recursive: true })

    const sourcePath = join(testFolder, 'source.pdf')
    const sourceBytes = await createSourcePdf()
    await writeFile(sourcePath, sourceBytes)
    const reservedPath = join(outputFolder, 'source - maximum.pdf')
    const reservedContents = new Uint8Array([1, 2, 3])
    await writeFile(reservedPath, reservedContents)
    console.log(`Created a ${sourceBytes.byteLength}-byte two-page source PDF.`)

    const cancelled = await compressMaximumDocumentForTests(
      sourcePath,
      async () => false,
      () => undefined
    )
    if (cancelled.kind !== 'cancelled') {
      throw new Error('Declining the warning must cancel compression.')
    }

    console.log('Starting the first compression.')
    const progressUpdates: CompressionProgress[] = []
    const outcome = await compressMaximumDocumentForTests(
      sourcePath,
      async () => true,
      (progress) => progressUpdates.push(progress)
    )
    console.log(`First compression outcome: ${outcome.kind}.`)
    if (outcome.kind !== 'produced') {
      throw new Error('The multipage smoke-test PDF should compress to a smaller file.')
    }
    if (outcome.result.size >= outcome.source.size) {
      throw new Error('The produced PDF must be smaller than its source.')
    }

    const outputBytes = await readFile(outcome.result.path)
    const outputPdf = await PDFDocument.load(outputBytes)
    if (outputPdf.getPageCount() !== 2) {
      throw new Error('The rebuilt PDF must contain both source pages.')
    }
    if (
      progressUpdates.length !== 2 ||
      progressUpdates.some(
        (progress, index) => progress.kind !== 'page' || progress.pageNumber !== index + 1
      ) ||
      progressUpdates.some((progress) => progress.kind !== 'page' || progress.pageCount !== 2)
    ) {
      throw new Error('The renderer must report progress for each page in order.')
    }

    const secondRun = await compressMaximumDocumentForTests(
      sourcePath,
      async () => true,
      () => undefined
    )
    if (secondRun.kind !== 'produced' || secondRun.result.path === outcome.result.path) {
      throw new Error('A repeated run must produce a distinct file without overwriting.')
    }
    const reservedAfter = await readFile(reservedPath)
    if (!reservedContents.every((byte, index) => byte === reservedAfter[index])) {
      throw new Error('An existing output file must remain unchanged.')
    }

    console.log(
      `Rebuilt ${outputPdf.getPageCount()} pages: ${outcome.source.size} -> ${outcome.result.size} bytes.`
    )
  } finally {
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
