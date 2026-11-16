import { dialog } from 'electron'
import { describe, markChosen } from './files'
import type { ChosenDocument } from '../../shared/types'

/** Records the user's choice, then describes it. */
async function accept(filePath: string): Promise<ChosenDocument> {
  markChosen(filePath)
  return describe(filePath)
}

/**
 * Opens the system file dialog and describes the document the user picked.
 *
 * Returns null when the user closes the dialog without choosing anything:
 * cancelling is a normal outcome, not an error.
 */
export async function chooseDocument(): Promise<ChosenDocument | null> {
  const result = await dialog.showOpenDialog({
    title: 'Choose a document',
    properties: ['openFile'],
    filters: [
      { name: 'Documents', extensions: ['pdf', 'doc', 'docx', 'odt', 'rtf', 'txt'] },
      { name: 'All files', extensions: ['*'] }
    ]
  })

  if (result.canceled || result.filePaths.length === 0) {
    return null
  }

  return accept(result.filePaths[0])
}

/** One PDF, for the operations that only make sense on a PDF. */
export async function choosePdfDocument(): Promise<ChosenDocument | null> {
  const result = await dialog.showOpenDialog({
    title: 'Choose the PDF to compress',
    properties: ['openFile'],
    filters: [{ name: 'PDF files', extensions: ['pdf'] }]
  })

  if (result.canceled || result.filePaths.length === 0) {
    return null
  }

  return accept(result.filePaths[0])
}

/** A Word document, for local conversion to PDF. */
export async function chooseWordDocument(): Promise<ChosenDocument | null> {
  const result = await dialog.showOpenDialog({
    title: 'Choose a Word document',
    properties: ['openFile'],
    filters: [{ name: 'Word documents', extensions: ['doc', 'docx'] }]
  })

  if (result.canceled || result.filePaths.length === 0) {
    return null
  }

  return accept(result.filePaths[0])
}

/** Same dialog, but accepting several PDF files at once. */
export async function choosePdfDocuments(): Promise<ChosenDocument[]> {
  const result = await dialog.showOpenDialog({
    title: 'Choose the PDF files to merge',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'PDF files', extensions: ['pdf'] }]
  })

  if (result.canceled) {
    return []
  }

  return Promise.all(result.filePaths.map(accept))
}
