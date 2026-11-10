import { ipcMain, shell } from 'electron'
import { chooseDocument, choosePdfDocument, choosePdfDocuments } from './choose'
import { mergePdfDocuments } from './merge'
import { compressDocument } from './compression'
import { wasChosen, wasProduced } from './files'
import { COMPRESSION_MODES, MERGE_LIMITS, type CompressionMode } from '../../shared/types'

/**
 * Checks an argument that came from the renderer before acting on it.
 *
 * The renderer is the untrusted side: it runs web code, and a compromised page
 * could call this channel with anything. The main process holds the file
 * system, so it validates instead of trusting.
 */
function assertFilePaths(value: unknown): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error('doc:merge expects an array of file paths.')
  }
  if (value.length < MERGE_LIMITS.minFiles) {
    throw new Error('Merging needs at least ' + MERGE_LIMITS.minFiles + ' files.')
  }
  if (value.length > MERGE_LIMITS.maxFiles) {
    throw new Error('Merging is limited to ' + MERGE_LIMITS.maxFiles + ' files at a time.')
  }
  return value as string[]
}

/** Only a file Xpert produced in this session may be opened or revealed. */
function assertProducedFile(value: unknown): string {
  if (typeof value !== 'string' || !wasProduced(value)) {
    throw new Error('Xpert can only open a document it produced itself.')
  }
  return value
}

/** Only a file the user picked themselves may be worked on. */
function assertChosenFile(value: unknown): string {
  if (typeof value !== 'string' || !wasChosen(value)) {
    throw new Error('Xpert can only work on a document you chose yourself.')
  }
  return value
}

function assertCompressionMode(value: unknown): CompressionMode {
  if (typeof value !== 'string' || !COMPRESSION_MODES.includes(value as CompressionMode)) {
    throw new Error('Unknown compression mode.')
  }
  return value as CompressionMode
}

/**
 * The complete list of doors the renderer may knock on for documents.
 * Everything that touches the file system lives behind one of these.
 */
export function registerDocumentHandlers(): void {
  ipcMain.handle('doc:choose', () => chooseDocument())
  ipcMain.handle('doc:choose-pdf', () => choosePdfDocument())
  ipcMain.handle('doc:choose-pdfs', () => choosePdfDocuments())
  ipcMain.handle('doc:merge', (_event, filePaths: unknown) =>
    mergePdfDocuments(assertFilePaths(filePaths))
  )
  ipcMain.handle('doc:compress', (event, mode: unknown, filePath: unknown) =>
    compressDocument(assertCompressionMode(mode), assertChosenFile(filePath), (progress) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send('doc:compression-progress', progress)
      }
    })
  )
  ipcMain.handle('doc:open', (_event, filePath: unknown) =>
    shell.openPath(assertProducedFile(filePath))
  )
  ipcMain.handle('doc:reveal', (_event, filePath: unknown) => {
    shell.showItemInFolder(assertProducedFile(filePath))
  })
}
