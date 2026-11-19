import { BrowserWindow, dialog, shell } from 'electron'
import { describe } from './files'
import { formatSize } from '../../shared/format'
import type { TranslationGuidanceOutcome } from '../../shared/types'

const DEEPL_DOCUMENT_TRANSLATION_URL = 'https://www.deepl.com/translator/files'

export async function guideDocumentTranslation(
  filePath: string
): Promise<TranslationGuidanceOutcome> {
  const source = await describe(filePath)
  const parent = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]

  const detail = [
    'Document: ' + source.name,
    'Current size: ' + formatSize(source.size),
    '',
    "Xpert will not send this document anywhere. It will only open DeepL's document",
    'translation page in your browser, and you choose there whether to upload it.',
    '',
    'DeepL is an online service operated by a company based in Germany. Your',
    'document would leave your computer and be processed on their servers. Do',
    'not do this if the document is confidential or belongs to a client.'
  ].join('\n')

  const { response } = await dialog.showMessageBox(parent, {
    type: 'warning',
    title: 'This document would leave your computer',
    message: "Open DeepL's document translation page?",
    detail,
    buttons: ['Cancel', 'Open DeepL'],
    defaultId: 0,
    cancelId: 0,
    noLink: true
  })

  if (response !== 1) {
    return { kind: 'cancelled' }
  }

  await shell.openExternal(DEEPL_DOCUMENT_TRANSLATION_URL)
  return { kind: 'guided', source }
}
