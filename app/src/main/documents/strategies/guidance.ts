import { BrowserWindow, dialog, shell } from 'electron'
import { describe, readPdfDocument } from '../files'
import { formatSize } from '../../../shared/format'
import type { CompressionOutcome } from '../../../shared/types'

const ILOVEPDF_COMPRESS_URL = 'https://www.ilovepdf.com/compress_pdf'

/**
 * Guidance mode: Xpert transfers nothing. It warns, and if the user accepts,
 * it opens the compression page of iLovePDF in their own browser so they can
 * upload the document themselves, knowingly.
 *
 * The warning is shown here, in the main process, on purpose. A warning drawn
 * by the renderer could be skipped by calling this channel directly; this one
 * cannot. The window is also blocked while the dialog is open, so the user
 * cannot click past it by accident.
 */
export async function guideToOnlineCompression(filePath: string): Promise<CompressionOutcome> {
  await readPdfDocument(filePath)
  const source = await describe(filePath)
  const parent = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]

  const detail = [
    'Document: ' + source.name,
    'Current size: ' + formatSize(source.size),
    '',
    'Xpert will not send this document anywhere. It will only open the iLovePDF',
    'compression page in your browser, and you choose there whether to upload it.',
    '',
    'iLovePDF is an online service hosted in Spain. Your document would leave',
    'your computer and be processed on their servers. Do not do this if the',
    'document is confidential or belongs to a client.'
  ].join('\n')

  const { response } = await dialog.showMessageBox(parent, {
    type: 'warning',
    title: 'This document would leave your computer',
    message: 'Open the iLovePDF website?',
    detail,
    buttons: ['Cancel', 'Open the website'],
    defaultId: 0,
    cancelId: 0,
    noLink: true
  })

  if (response !== 1) {
    return { kind: 'cancelled' }
  }

  await shell.openExternal(ILOVEPDF_COMPRESS_URL)
  return { kind: 'guided', source }
}
