import { contextBridge, ipcRenderer } from 'electron'
import type { PageRenderRequest, PageRenderResponse } from '../shared/page-render'

const pageRenderer = {
  onRequest(callback: (request: PageRenderRequest) => void): void {
    ipcRenderer.on('pdf-render:request', (_event, request: PageRenderRequest) => callback(request))
  },
  sendResponse(response: PageRenderResponse): void {
    ipcRenderer.send('pdf-render:response', response)
  },
  ready(): void {
    ipcRenderer.send('pdf-render:ready')
  }
}

contextBridge.exposeInMainWorld('pageRenderer', pageRenderer)
