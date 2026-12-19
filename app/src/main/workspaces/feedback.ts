import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { mkdir, readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import { isFeedbackInput, isFeedbackRecords, type FeedbackRecord } from '../../shared/feedback'

const DATA_FILENAME = 'feedback.json'
let writeQueue: Promise<void> = Promise.resolve()

function dataPath(): string {
  return join(app.getPath('userData'), DATA_FILENAME)
}

function isMissingFile(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT'
}

function isExistingFile(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'EEXIST'
}

async function readFeedback(): Promise<FeedbackRecord[]> {
  try {
    const text = await readFile(dataPath(), 'utf8')
    const parsed: unknown = JSON.parse(text)
    if (!isFeedbackRecords(parsed)) {
      throw new Error('Invalid local feedback data.')
    }
    return parsed
  } catch (error) {
    if (isMissingFile(error)) {
      return []
    }
    console.error('Unable to read local feedback', error)
    throw new Error(
      'Xpert n’a pas pu lire les avis conservés sur cet ordinateur. Vérifiez les permissions du dossier de l’application.',
      { cause: error }
    )
  }
}

async function appendFeedback(value: unknown): Promise<FeedbackRecord> {
  if (!isFeedbackInput(value)) {
    throw new Error('Vérifiez votre choix de visage, le commentaire et l’écran concerné.')
  }

  const record: FeedbackRecord = {
    ...value,
    comment: value.comment.trim(),
    appVersion: app.getVersion(),
    createdAt: new Date().toISOString()
  }
  const operation = writeQueue.then(async () => {
    try {
      const feedback = await readFeedback()
      feedback.push(record)
      await mkdir(app.getPath('userData'), { recursive: true })
      await writeFile(dataPath(), JSON.stringify(feedback), {
        encoding: 'utf8',
        mode: 0o600
      })
    } catch (error) {
      console.error('Unable to save local feedback', error)
      throw new Error(
        'Xpert n’a pas pu enregistrer votre avis sur cet ordinateur. Vérifiez l’espace disponible et les permissions, puis réessayez.',
        { cause: error }
      )
    }
  })
  writeQueue = operation.then(
    () => undefined,
    () => undefined
  )
  await operation
  return record
}

async function exportFeedback(event: Electron.IpcMainInvokeEvent): Promise<'saved' | 'cancelled'> {
  await writeQueue
  const feedback = await readFeedback()
  if (feedback.length === 0) {
    throw new Error('Aucun avis n’est encore enregistré sur cet ordinateur.')
  }

  const parent = BrowserWindow.fromWebContents(event.sender)
  const confirmation = {
    type: 'warning' as const,
    title: 'Préparer vos avis pour un courriel ?',
    message: 'Xpert va créer un fichier sur cet ordinateur, sans envoyer de courriel.',
    detail:
      'Le fichier contient uniquement les avis, l’écran concerné, la version de Xpert et la date. Xpert n’ajoute pas automatiquement de nom, de fichier ou de capture. Votre commentaire peut contenir des informations que vous avez saisies. Vous choisirez vous-même si vous joignez le fichier à un message.',
    buttons: ['Choisir un emplacement', 'Annuler'],
    defaultId: 1,
    cancelId: 1,
    noLink: true
  }
  let confirmationResult: Electron.MessageBoxReturnValue
  try {
    confirmationResult = parent
      ? await dialog.showMessageBox(parent, confirmation)
      : await dialog.showMessageBox(confirmation)
  } catch (error) {
    console.error('Unable to request confirmation before feedback export', error)
    throw new Error('Xpert n’a pas pu demander votre accord. Aucun avis n’a été exporté.', {
      cause: error
    })
  }
  if (confirmationResult.response !== 0) {
    return 'cancelled'
  }

  const date = new Date().toISOString().slice(0, 10)
  const saveOptions = {
    title: 'Enregistrer les avis de Xpert',
    defaultPath: join(app.getPath('documents'), `avis-xpert-${date}.json`),
    buttonLabel: 'Enregistrer',
    filters: [{ name: 'Fichier JSON', extensions: ['json'] }],
    showOverwriteConfirmation: false
  }
  let saveResult: Electron.SaveDialogReturnValue
  try {
    saveResult = parent
      ? await dialog.showSaveDialog(parent, saveOptions)
      : await dialog.showSaveDialog(saveOptions)
  } catch (error) {
    console.error('Unable to open the feedback export save dialog', error)
    throw new Error(
      'Xpert n’a pas pu ouvrir la fenêtre de choix du fichier. Aucun avis n’a été exporté.',
      { cause: error }
    )
  }
  const { filePath, canceled } = saveResult
  if (canceled || !filePath) {
    return 'cancelled'
  }

  try {
    await writeFile(filePath, JSON.stringify(feedback, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
      flag: 'wx'
    })
    return 'saved'
  } catch (error) {
    if (isExistingFile(error)) {
      throw new Error(
        'Ce fichier existe déjà et Xpert ne le remplacera pas. Choisissez un autre nom ou emplacement.',
        { cause: error }
      )
    }
    console.error('Unable to export local feedback', error)
    throw new Error(
      'Xpert n’a pas pu créer le fichier des avis. Vérifiez les permissions et l’espace disponible, puis réessayez.',
      { cause: error }
    )
  }
}

export function registerFeedbackHandlers(): void {
  ipcMain.handle('feedback:get', async () => {
    await writeQueue
    return readFeedback()
  })
  ipcMain.handle('feedback:save', (_event, value: unknown) => appendFeedback(value))
  ipcMain.handle('feedback:export', (event) => exportFeedback(event))
}
