import { basename, extname, join } from 'path'
import { readFile, writeFile } from 'fs/promises'
import { BrowserWindow, dialog } from 'electron'
import { PDFDocument } from 'pdf-lib'
import { describe, markProduced, outputFolder } from '../files'
import { openPdfPageRenderer } from '../page-renderer'
import { formatSize } from '../../../shared/format'
import type { ChosenDocument, CompressionOutcome, CompressionProgress } from '../../../shared/types'

const MAXIMUM_DPI = 150
const MAXIMUM_JPEG_QUALITY = 0.7
const RENDER_SCALE = MAXIMUM_DPI / 72

async function confirmMaximumCompression(source: ChosenDocument): Promise<boolean> {
  const parent = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
  const warning = {
    type: 'warning' as const,
    title: 'The text in this PDF will no longer be selectable',
    message: 'Continue with maximum compression?',
    detail: [
      'Document: ' + source.name,
      'Current size: ' + formatSize(source.size),
      '',
      'Every page will become an image. The text will no longer be selectable, searchable, or',
      'readable by a screen reader. The original file will remain unchanged.'
    ].join('\n'),
    buttons: ['Cancel', 'Continue'],
    defaultId: 0,
    cancelId: 0,
    noLink: true
  }
  const { response } = parent
    ? await dialog.showMessageBox(parent, warning)
    : await dialog.showMessageBox(warning)

  return response === 1
}

function isAlreadyExistsError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'EEXIST'
}

async function writeWithoutOverwrite(
  folder: string,
  fileName: string,
  contents: Uint8Array
): Promise<string> {
  const extension = extname(fileName)
  const stem = basename(fileName, extension)

  for (let attempt = 1; ; attempt++) {
    const candidateName = attempt === 1 ? fileName : `${stem} (${attempt})${extension}`
    const candidate = join(folder, candidateName)
    try {
      await writeFile(candidate, contents, { flag: 'wx' })
      return candidate
    } catch (error) {
      if (!isAlreadyExistsError(error)) {
        throw error
      }
    }
  }
}

async function renderMaximumPdf(
  sourceBytes: Uint8Array,
  onProgress: (progress: CompressionProgress) => void
): Promise<Uint8Array> {
  const renderer = await openPdfPageRenderer(sourceBytes)
  const compressed = await PDFDocument.create()

  try {
    for (let pageNumber = 1; pageNumber <= renderer.pageCount; pageNumber++) {
      onProgress({ pageNumber, pageCount: renderer.pageCount })
      const rendered = await renderer.renderPage(pageNumber, RENDER_SCALE, MAXIMUM_JPEG_QUALITY)
      const image = await compressed.embedJpg(rendered.jpeg)
      const page = compressed.addPage([rendered.width, rendered.height])
      page.drawImage(image, {
        x: 0,
        y: 0,
        width: rendered.width,
        height: rendered.height
      })
    }
    return compressed.save()
  } finally {
    renderer.close()
  }
}

async function compressMaximumDocumentWithConfirmation(
  filePath: string,
  confirm: (source: ChosenDocument) => Promise<boolean>,
  onProgress: (progress: CompressionProgress) => void
): Promise<CompressionOutcome> {
  const source = await describe(filePath)
  if (!(await confirm(source))) {
    return { kind: 'cancelled' }
  }

  let sourceBytes: Uint8Array
  try {
    sourceBytes = await readFile(filePath)
  } catch {
    throw new Error('The file ' + source.name + ' could not be read.')
  }

  let compressedBytes: Uint8Array
  try {
    await PDFDocument.load(sourceBytes)
    compressedBytes = await renderMaximumPdf(sourceBytes, onProgress)
  } catch {
    throw new Error(
      'The file ' +
        source.name +
        ' could not be compressed. It may be damaged or password-protected.'
    )
  }

  if (compressedBytes.byteLength >= source.size) {
    return {
      kind: 'no-gain',
      source,
      attemptedSize: compressedBytes.byteLength,
      reason: 'The rendered PDF was not smaller than the original.'
    }
  }

  const targetFolder = await outputFolder()
  const baseName = basename(source.name, extname(source.name))
  const target = await writeWithoutOverwrite(
    targetFolder,
    baseName + ' - maximum.pdf',
    compressedBytes
  )
  markProduced(target)

  const result = await describe(target)
  return {
    kind: 'produced',
    source,
    result,
    saved: source.size - result.size
  }
}

export function compressMaximumDocument(
  filePath: string,
  onProgress: (progress: CompressionProgress) => void
): Promise<CompressionOutcome> {
  return compressMaximumDocumentWithConfirmation(filePath, confirmMaximumCompression, onProgress)
}

export function compressMaximumDocumentForTests(
  filePath: string,
  confirm: (source: ChosenDocument) => Promise<boolean>,
  onProgress: (progress: CompressionProgress) => void
): Promise<CompressionOutcome> {
  return compressMaximumDocumentWithConfirmation(filePath, confirm, onProgress)
}
