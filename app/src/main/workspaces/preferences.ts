import { app, ipcMain } from 'electron'
import { readFile, mkdir, writeFile } from 'fs/promises'
import { join } from 'path'
import {
  DEFAULT_USER_PREFERENCES,
  isUserPreferences,
  type UserPreferences
} from '../../shared/preferences'

const DATA_FILENAME = 'user-preferences.json'
let writeQueue: Promise<void> = Promise.resolve()

function dataPath(): string {
  return join(app.getPath('userData'), DATA_FILENAME)
}

async function readPreferences(): Promise<UserPreferences> {
  try {
    const text = await readFile(dataPath(), 'utf8')
    const parsed: unknown = JSON.parse(text)
    if (!isUserPreferences(parsed)) {
      throw new Error('Invalid local user preferences.')
    }
    return parsed
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
      return DEFAULT_USER_PREFERENCES
    }
    console.error('Unable to read local user preferences', error)
    throw new Error(
      'Xpert n’a pas pu lire vos réglages locaux. Vérifiez les permissions du dossier de l’application.',
      { cause: error }
    )
  }
}

async function writePreferences(value: unknown): Promise<UserPreferences> {
  if (!isUserPreferences(value)) {
    throw new Error('Vérifiez votre prénom et le niveau de taille du texte sélectionné.')
  }

  const preferences = { ...value, firstName: value.firstName.trim() }
  const operation = writeQueue.then(async () => {
    try {
      await mkdir(app.getPath('userData'), { recursive: true })
      await writeFile(dataPath(), JSON.stringify(preferences), {
        encoding: 'utf8',
        mode: 0o600
      })
    } catch (error) {
      console.error('Unable to save local user preferences', error)
      throw new Error(
        'Xpert n’a pas pu enregistrer vos réglages sur cet ordinateur. Vérifiez l’espace disponible et les permissions.',
        { cause: error }
      )
    }
  })
  writeQueue = operation.then(
    () => undefined,
    () => undefined
  )
  await operation
  return preferences
}

export function registerPreferenceHandlers(): void {
  ipcMain.handle('preferences:get', async () => {
    await writeQueue
    return { preferences: await readPreferences(), version: app.getVersion() }
  })
  ipcMain.handle('preferences:save', (_event, value: unknown) => writePreferences(value))
}
