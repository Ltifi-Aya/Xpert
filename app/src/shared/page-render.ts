export type PageRenderRequest =
  | { requestId: string; action: 'load'; pdfData: Uint8Array }
  | {
      requestId: string
      action: 'render'
      pageNumber: number
      scale: number
      quality: number
    }
  | { requestId: string; action: 'encode-image'; imageBytes: Uint8Array; quality: number }

export type PageRenderResponse =
  | { requestId: string; kind: 'loaded'; pageCount: number }
  | { requestId: string; kind: 'rendered'; jpeg: Uint8Array; width: number; height: number }
  | { requestId: string; kind: 'image-encoded'; jpeg: Uint8Array; width: number; height: number }
  | { requestId: string; kind: 'error'; message: string }
