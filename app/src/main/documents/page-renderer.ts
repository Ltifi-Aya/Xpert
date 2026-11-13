import { randomUUID } from 'crypto'
import { BrowserWindow, ipcMain, type IpcMainEvent } from 'electron'
import { join } from 'path'
import type { PageRenderRequest, PageRenderResponse } from '../../shared/page-render'

const REQUEST_TIMEOUT_MS = 60_000

export interface PdfPageRenderer {
  pageCount: number
  renderPage(pageNumber: number, scale: number, quality: number): Promise<RenderedPdfPage>
  encodeImage(imageBytes: Uint8Array, quality: number): Promise<RenderedPdfPage>
  close(): void
}

export interface RenderedPdfPage {
  jpeg: Uint8Array
  width: number
  height: number
}

function isPageRenderResponse(value: unknown): value is PageRenderResponse {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const record = value as Record<string, unknown>
  if (typeof record.requestId !== 'string') {
    return false
  }

  switch (record.kind) {
    case 'loaded':
      return Number.isInteger(record.pageCount) && (record.pageCount as number) > 0
    case 'rendered':
    case 'image-encoded':
      return (
        record.jpeg instanceof Uint8Array &&
        typeof record.width === 'number' &&
        Number.isFinite(record.width) &&
        record.width > 0 &&
        typeof record.height === 'number' &&
        Number.isFinite(record.height) &&
        record.height > 0
      )
    case 'error':
      return typeof record.message === 'string'
    default:
      return false
  }
}

function assertRenderOptions(pageNumber: number, scale: number, quality: number): void {
  if (!Number.isInteger(pageNumber) || pageNumber < 1) {
    throw new Error('The page number must be a positive integer.')
  }
  if (!Number.isFinite(scale) || scale <= 0) {
    throw new Error('The render scale must be greater than zero.')
  }
  if (!Number.isFinite(quality) || quality < 0 || quality > 1) {
    throw new Error('JPEG quality must be between zero and one.')
  }
}

export async function openPdfPageRenderer(pdfData: Uint8Array): Promise<PdfPageRenderer> {
  if (pdfData.byteLength === 0) {
    throw new Error('The PDF is empty.')
  }

  const rendererWindow = new BrowserWindow({
    width: 1,
    height: 1,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/page-render.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false
    }
  })
  const pending = new Map<
    string,
    {
      resolve: (response: PageRenderResponse) => void
      reject: (error: Error) => void
      timer: NodeJS.Timeout
    }
  >()
  let closed = false
  let resolveReady: (() => void) | undefined
  let readyTimer: NodeJS.Timeout | undefined
  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = resolve
    readyTimer = setTimeout(
      () => reject(new Error('The PDF page renderer did not become ready.')),
      REQUEST_TIMEOUT_MS
    )
  })

  const rejectPending = (error: Error): void => {
    for (const [requestId, request] of pending) {
      clearTimeout(request.timer)
      request.reject(error)
      pending.delete(requestId)
    }
  }

  const onReady = (event: IpcMainEvent): void => {
    if (event.sender.id === rendererWindow.webContents.id) {
      resolveReady?.()
    }
  }
  const onResponse = (event: IpcMainEvent, value: unknown): void => {
    if (event.sender.id !== rendererWindow.webContents.id || !isPageRenderResponse(value)) {
      return
    }
    const request = pending.get(value.requestId)
    if (request === undefined) {
      return
    }
    clearTimeout(request.timer)
    pending.delete(value.requestId)
    request.resolve(value)
  }

  const cleanup = (): void => {
    if (closed) {
      return
    }
    closed = true
    if (readyTimer !== undefined) {
      clearTimeout(readyTimer)
    }
    ipcMain.removeListener('pdf-render:ready', onReady)
    ipcMain.removeListener('pdf-render:response', onResponse)
    rejectPending(new Error('The PDF page renderer was closed before completing the request.'))
    if (!rendererWindow.isDestroyed()) {
      rendererWindow.destroy()
    }
  }

  const request = (
    payload:
      | { action: 'load'; pdfData: Uint8Array }
      | { action: 'render'; pageNumber: number; scale: number; quality: number }
      | { action: 'encode-image'; imageBytes: Uint8Array; quality: number }
  ): Promise<PageRenderResponse> => {
    if (closed || rendererWindow.isDestroyed()) {
      return Promise.reject(new Error('The PDF page renderer is closed.'))
    }

    const requestId = randomUUID()
    const message = { ...payload, requestId } as PageRenderRequest
    return new Promise<PageRenderResponse>((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(requestId)
        reject(new Error('The PDF page renderer timed out.'))
      }, REQUEST_TIMEOUT_MS)
      pending.set(requestId, { resolve, reject, timer })
      rendererWindow.webContents.send('pdf-render:request', message)
    })
  }

  ipcMain.on('pdf-render:ready', onReady)
  ipcMain.on('pdf-render:response', onResponse)
  rendererWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  rendererWindow.webContents.on('will-navigate', (event) => event.preventDefault())

  try {
    const rendererUrl = process.env['ELECTRON_RENDERER_URL']
    if (rendererUrl) {
      await rendererWindow.loadURL(new URL('page-render.html', rendererUrl).toString())
    } else {
      await rendererWindow.loadFile(join(__dirname, '../renderer/page-render.html'))
    }
    await ready
    if (readyTimer !== undefined) {
      clearTimeout(readyTimer)
    }

    const loaded = await request({ action: 'load', pdfData })
    if (loaded.kind === 'error') {
      throw new Error(loaded.message)
    }
    if (loaded.kind !== 'loaded') {
      throw new Error('The PDF page renderer returned an unexpected load response.')
    }

    return {
      pageCount: loaded.pageCount,
      renderPage: async (pageNumber, scale, quality) => {
        if (pageNumber > loaded.pageCount) {
          throw new Error('The page number is outside the document.')
        }
        assertRenderOptions(pageNumber, scale, quality)
        const rendered = await request({ action: 'render', pageNumber, scale, quality })
        if (rendered.kind === 'error') {
          throw new Error(rendered.message)
        }
        if (rendered.kind !== 'rendered') {
          throw new Error('The PDF page renderer returned an unexpected page response.')
        }
        return { jpeg: rendered.jpeg, width: rendered.width, height: rendered.height }
      },
      encodeImage: async (imageBytes, quality) => {
        if (imageBytes.byteLength === 0) {
          throw new Error('The image is empty.')
        }
        if (!Number.isFinite(quality) || quality < 0 || quality > 1) {
          throw new Error('JPEG quality must be between zero and one.')
        }
        const encoded = await request({ action: 'encode-image', imageBytes, quality })
        if (encoded.kind === 'error') {
          throw new Error(encoded.message)
        }
        if (encoded.kind !== 'image-encoded') {
          throw new Error('The PDF page renderer returned an unexpected image response.')
        }
        return { jpeg: encoded.jpeg, width: encoded.width, height: encoded.height }
      },
      close: cleanup
    }
  } catch (error) {
    cleanup()
    throw error
  }
}
