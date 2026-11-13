import { basename, extname } from 'path'
import { readFile } from 'fs/promises'
import type {
  CompressionOutcome,
  CompressionProgress
} from '../../../shared/types'
import { describe, markProduced, outputFolder, writeWithoutOverwrite } from '../files'
import { openPdfPageRenderer } from '../page-renderer'
import { recompressPdfImages, type PdfImagesCompressionResult } from '../pdf-images'

const STANDARD_JPEG_QUALITY = 0.8

async function compressStandardDocumentWithProgress(
  filePath: string,
  onProgress: (progress: CompressionProgress) => void
): Promise<CompressionOutcome> {
  const source = await describe(filePath)

  let sourceBytes: Uint8Array
  try {
    sourceBytes = await readFile(filePath)
  } catch (error) {
    const detail = error instanceof Error ? ': ' + error.message : ''
    throw new Error('The file ' + source.name + ' could not be read' + detail + '.')
  }

  let result: PdfImagesCompressionResult
  try {
    const renderer = await openPdfPageRenderer(sourceBytes)
    try {
      result = await recompressPdfImages(
        sourceBytes,
        (imageBytes) => renderer.encodeImage(imageBytes, STANDARD_JPEG_QUALITY),
        (progress) =>
          onProgress({
            kind: 'image',
            imageNumber: progress.imageNumber,
            imageCount: progress.imageCount
          })
      )
    } finally {
      renderer.close()
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    throw new Error(
      'The file ' + source.name + ' could not be compressed: ' + detail
    )
  }

  if (result.pdfBytes.byteLength >= source.size) {
    return {
      kind: 'no-gain',
      mode: 'standard',
      source,
      attemptedSize: result.pdfBytes.byteLength,
      reason: 'Recompressing supported JPEG images did not make the PDF smaller.',
      ignoredImageCount: result.ignoredImageCount
    }
  }

  const targetFolder = await outputFolder()
  const baseName = basename(source.name, extname(source.name))
  const target = await writeWithoutOverwrite(
    targetFolder,
    baseName + ' - standard.pdf',
    result.pdfBytes
  )
  markProduced(target)

  const document = await describe(target)
  return {
    kind: 'produced',
    mode: 'standard',
    source,
    result: document,
    saved: source.size - document.size,
    ignoredImageCount: result.ignoredImageCount
  }
}

export function compressStandardDocument(
  filePath: string,
  onProgress: (progress: CompressionProgress) => void
): Promise<CompressionOutcome> {
  return compressStandardDocumentWithProgress(filePath, onProgress)
}
