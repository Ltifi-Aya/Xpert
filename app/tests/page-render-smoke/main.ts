import { app } from 'electron'
import { PDFDocument, rgb } from 'pdf-lib'
import { openPdfPageRenderer } from '../../src/main/documents/page-renderer'

async function runSmokeTest(): Promise<void> {
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([200, 200])
  page.drawText('PDF page render smoke test', {
    x: 20,
    y: 90,
    size: 12,
    color: rgb(0, 0, 0)
  })

  const renderer = await openPdfPageRenderer(await pdf.save())
  try {
    if (renderer.pageCount !== 1) {
      throw new Error('Expected the smoke-test PDF to contain one page.')
    }
    const rendered = await renderer.renderPage(1, 1, 0.8)
    if (rendered.jpeg.length < 4 || rendered.jpeg[0] !== 0xff || rendered.jpeg[1] !== 0xd8) {
      throw new Error('The rendered page does not have a JPEG signature.')
    }
    console.log(`Rendered one PDF page as a ${rendered.jpeg.length}-byte JPEG.`)
  } finally {
    renderer.close()
  }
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
