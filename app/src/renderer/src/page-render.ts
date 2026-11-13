import {
  GlobalWorkerOptions,
  getDocument,
  type PDFDocumentProxy
} from 'pdfjs-dist/legacy/build/pdf.mjs'
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.mjs?url'
import type { PageRenderRequest, PageRenderResponse } from '../../shared/page-render'

declare global {
  interface Window {
    pageRenderer: {
      onRequest(callback: (request: PageRenderRequest) => void): void
      sendResponse(response: PageRenderResponse): void
      ready(): void
    }
  }
}

GlobalWorkerOptions.workerSrc = pdfWorkerUrl

let pdfDocument: PDFDocumentProxy | null = null
let requestQueue = Promise.resolve()

async function handleRequest(request: PageRenderRequest): Promise<PageRenderResponse> {
  if (request.action === 'load') {
    pdfDocument = await getDocument({ data: request.pdfData }).promise
    return { requestId: request.requestId, kind: 'loaded', pageCount: pdfDocument.numPages }
  }

  if (request.action === 'encode-image') {
    if (request.imageBytes.byteLength === 0) {
      throw new Error('The image is empty.')
    }
    if (!Number.isFinite(request.quality) || request.quality < 0 || request.quality > 1) {
      throw new Error('JPEG quality must be between zero and one.')
    }

    const imageUrl = URL.createObjectURL(
      new Blob([request.imageBytes.slice().buffer], { type: 'image/jpeg' })
    )
    const image = new Image()
    image.src = imageUrl
    try {
      await image.decode()
    } catch (error) {
      URL.revokeObjectURL(imageUrl)
      throw new Error('Chromium could not decode the JPEG source image.', { cause: error })
    }

    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight

    try {
      const context = canvas.getContext('2d')
      if (context === null) {
        throw new Error('Chromium could not create an image canvas.')
      }

      context.drawImage(image, 0, 0)
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => {
            if (result === null) {
              reject(new Error('Chromium could not encode the image as JPEG.'))
            } else {
              resolve(result)
            }
          },
          'image/jpeg',
          request.quality
        )
      })

      return {
        requestId: request.requestId,
        kind: 'image-encoded',
        jpeg: new Uint8Array(await blob.arrayBuffer()),
        width: image.naturalWidth,
        height: image.naturalHeight
      }
    } finally {
      URL.revokeObjectURL(imageUrl)
      canvas.width = 0
      canvas.height = 0
    }
  }

  if (pdfDocument === null) {
    throw new Error('Load a PDF before rendering a page.')
  }
  if (!Number.isInteger(request.pageNumber) || request.pageNumber < 1) {
    throw new Error('The page number must be a positive integer.')
  }
  if (request.pageNumber > pdfDocument.numPages) {
    throw new Error('The page number is outside the document.')
  }
  if (!Number.isFinite(request.scale) || request.scale <= 0) {
    throw new Error('The render scale must be greater than zero.')
  }
  if (!Number.isFinite(request.quality) || request.quality < 0 || request.quality > 1) {
    throw new Error('JPEG quality must be between zero and one.')
  }

  const page = await pdfDocument.getPage(request.pageNumber)
  const viewport = page.getViewport({ scale: request.scale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)

  try {
    const context = canvas.getContext('2d')
    if (context === null) {
      throw new Error('Chromium could not create a canvas context.')
    }

    await page.render({ canvas, canvasContext: context, viewport }).promise
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result === null) {
            reject(new Error('Chromium could not encode the rendered page as JPEG.'))
          } else {
            resolve(result)
          }
        },
        'image/jpeg',
        request.quality
      )
    })

    return {
      requestId: request.requestId,
      kind: 'rendered',
      jpeg: new Uint8Array(await blob.arrayBuffer()),
      width: viewport.width / request.scale,
      height: viewport.height / request.scale
    }
  } finally {
    page.cleanup()
    canvas.width = 0
    canvas.height = 0
  }
}

window.pageRenderer.onRequest((request) => {
  requestQueue = requestQueue.then(async () => {
    try {
      window.pageRenderer.sendResponse(await handleRequest(request))
    } catch (error) {
      window.pageRenderer.sendResponse({
        requestId: request.requestId,
        kind: 'error',
        message: error instanceof Error ? error.message : String(error)
      })
    }
  })
})

window.pageRenderer.ready()
