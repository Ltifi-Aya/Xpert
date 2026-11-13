import type { CompressionMode, CompressionProgress } from '../../../shared/types'

/**
 * Everything the user reads about compression lives here, in one file, so the
 * wording can be reviewed and changed without touching any logic.
 *
 * `promise` is the single line shown on the mode card. `warning` is the cost,
 * stated before the user commits. `steps` is what "Show me how" reveals, so
 * the user can learn to do it without Xpert next time.
 */
export interface ModeCopy {
  title: string
  promise: string
  warning: string | null
  steps: string[]
  progress: (progress: CompressionProgress) => string
  complete: string | null
  ignoredImagesLabel: string | null
}

export const COMPRESSION_COPY: Record<CompressionMode, ModeCopy> = {
  guidance: {
    title: 'Use the iLovePDF website',
    promise: 'The best results, but your document is uploaded to an online service.',
    warning: 'Your document would leave this computer. Never do this with a client document.',
    steps: [
      'Xpert shows you the size of your document, then opens ilovepdf.com in your browser.',
      'On the website, drag your document onto the page, or click "Select PDF file" and pick it.',
      'Choose a compression level, then click "Compress PDF".',
      'The website prepares the file, then offers a "Download compressed PDF" button.',
      'The downloaded file is in your Downloads folder. Compare its size with the one Xpert showed you.',
      'Remember: the document has been sent to a company in Spain. Only do this when the document is not confidential.'
    ],
    progress: () => '',
    complete: null,
    ignoredImagesLabel: null
  },
  maximum: {
    title: 'Maximum compression',
    promise: 'Turns every page into a picture. Very small files, ideal for scans.',
    warning:
      'The text becomes part of the picture: it can no longer be selected, copied or searched.',
    steps: [
      'Xpert draws each page of your document, exactly as you see it on screen.',
      'Each page is then saved as a compressed picture, which takes far less space than the original page.',
      'All those pictures are assembled back into a new PDF, in the same order.',
      'Your original document is untouched. The new one is in your Xpert folder.',
      'Because the pages are now pictures, the text inside them cannot be selected any more. That is why this mode suits documents that were scanned, where the text was never selectable to begin with.'
    ],
    progress: (progress) =>
      progress.kind === 'page'
        ? `Rendering page ${progress.pageNumber} of ${progress.pageCount}…`
        : `Compressing image ${progress.imageNumber} of ${progress.imageCount}…`,
    complete: 'Maximum compression is complete.',
    ignoredImagesLabel: null
  },
  standard: {
    title: 'Standard compression',
    promise: 'Shrinks the images inside the document. The text stays selectable.',
    warning: null,
    steps: [
      'Xpert looks inside your document for the pictures it contains, which is where almost all the weight is.',
      'Each picture is saved again at a lower quality, small enough to save space but still clear on screen.',
      'The text is not touched at all: it stays selectable, searchable and copyable.',
      'A picture stored in a format Xpert cannot read is left exactly as it was, so nothing breaks.',
      'Your original document is untouched. The new one is in your Xpert folder.'
    ],
    progress: (progress) =>
      progress.kind === 'image'
        ? `Compressing image ${progress.imageNumber} of ${progress.imageCount}…`
        : `Rendering page ${progress.pageNumber} of ${progress.pageCount}…`,
    complete: 'Standard compression is complete.',
    ignoredImagesLabel: 'Images left unchanged'
  }
}

export const COMPRESSION_NO_GAIN_COPY: Record<
  'maximum' | 'standard',
  (ignoredImageCount: number) => string
> = {
  maximum: () =>
    'This document is already more compact than its pages rendered as pictures. Maximum mode works best on scans.',
  standard: (ignoredImageCount) =>
    ignoredImageCount === 0
      ? 'Standard did not make the PDF smaller. It can only recompress supported JPEG images, which may be absent or already compact.'
      : `Standard did not make the PDF smaller. It only recompresses supported JPEG images; ${ignoredImageCount} other image${ignoredImageCount === 1 ? '' : 's'} were left unchanged.`
}
