import { randomUUID } from 'crypto'
import { app, BrowserWindow, ipcMain, Notification } from 'electron'
import { mkdir, readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import { isKnownMeetingUrl, getMeetingProvider } from '../../shared/meetings'
import type { ClientCity, MissionToolsData, SavedMeetingReminder } from '../../shared/timezones'

const REMINDER_LEAD_TIME_MS = 15 * 60 * 1000
const MAX_REMINDER_AGE_MS = 90 * 24 * 60 * 60 * 1000
const MAX_TIMER_DELAY_MS = 2_147_483_647
const DATA_FILENAME = 'mission-tools.json'

let writeQueue: Promise<void> = Promise.resolve()
const reminderTimers = new Map<string, NodeJS.Timeout>()

function dataPath(): string {
  return join(app.getPath('userData'), DATA_FILENAME)
}

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value })
    return true
  } catch {
    return false
  }
}

function isClientCity(value: unknown): value is ClientCity {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const record = value as Record<string, unknown>
  const name = record.name
  const hasControlCharacter =
    typeof name === 'string' &&
    Array.from(name).some((character) => {
      const code = character.charCodeAt(0)
      return code >= 0 && code <= 31
    })
  return (
    typeof record.name === 'string' &&
    record.name.trim().length > 0 &&
    record.name.length <= 80 &&
    !hasControlCharacter &&
    typeof record.timeZone === 'string' &&
    record.timeZone.length <= 100 &&
    isTimeZone(record.timeZone)
  )
}

function isSavedReminder(value: unknown): value is SavedMeetingReminder {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const record = value as Record<string, unknown>
  return (
    typeof record.id === 'string' &&
    /^[0-9a-f-]{36}$/i.test(record.id) &&
    typeof record.startsAt === 'number' &&
    Number.isSafeInteger(record.startsAt) &&
    typeof record.url === 'string' &&
    isKnownMeetingUrl(record.url)
  )
}

function isMissionToolsData(value: unknown): value is MissionToolsData {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const record = value as Record<string, unknown>
  return (
    Array.isArray(record.clients) &&
    record.clients.length <= 30 &&
    record.clients.every(isClientCity) &&
    Array.isArray(record.reminders) &&
    record.reminders.length <= 30 &&
    record.reminders.every(isSavedReminder)
  )
}

function invalidStorageError(error: unknown): Error {
  return new Error(
    'Xpert n’a pas pu lire les données locales des fuseaux horaires. Vérifiez les permissions du dossier de l’application.',
    { cause: error }
  )
}

async function readMissionToolsData(): Promise<MissionToolsData> {
  try {
    const text = await readFile(dataPath(), 'utf8')
    const parsed: unknown = JSON.parse(text)
    if (!isMissionToolsData(parsed)) {
      throw new Error('Invalid local mission-tools data.')
    }
    return {
      clients: parsed.clients,
      reminders: parsed.reminders.filter((reminder) => reminder.startsAt > Date.now())
    }
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
      return { clients: [], reminders: [] }
    }
    console.error('Unable to read local mission-tools data', error)
    throw invalidStorageError(error)
  }
}

async function writeMissionToolsData(data: MissionToolsData): Promise<void> {
  try {
    await mkdir(app.getPath('userData'), { recursive: true })
    await writeFile(dataPath(), JSON.stringify(data), { encoding: 'utf8', mode: 0o600 })
  } catch (error) {
    console.error('Unable to save local mission-tools data', error)
    throw new Error(
      'Xpert n’a pas pu enregistrer ces informations sur cet ordinateur. Vérifiez l’espace disponible et les permissions.',
      { cause: error }
    )
  }
}

function updateMissionToolsData<T>(update: (data: MissionToolsData) => T): Promise<T> {
  const operation = writeQueue.then(async () => {
    const data = await readMissionToolsData()
    const result = update(data)
    await writeMissionToolsData(data)
    return result
  })
  writeQueue = operation.then(
    () => undefined,
    () => undefined
  )
  return operation
}

function assertClientCities(value: unknown): ClientCity[] {
  if (!Array.isArray(value) || value.length > 30 || !value.every(isClientCity)) {
    throw new Error('Vérifiez le nom et le fuseau horaire de chaque ville (30 villes maximum).')
  }
  const cities = value.map((city) => ({
    name: city.name.trim(),
    timeZone: city.timeZone.trim()
  }))
  const unique = new Set(cities.map(({ name, timeZone }) => `${name.toLowerCase()}|${timeZone}`))
  if (unique.size !== cities.length) {
    throw new Error('Cette ville et ce fuseau horaire sont déjà enregistrés.')
  }
  return cities
}

function reminderClick(reminder: SavedMeetingReminder): void {
  if (!Notification.isSupported()) {
    console.error('Desktop notifications are unavailable; the meeting reminder was not displayed.')
    return
  }
  const notification = new Notification({
    title: 'Votre réunion commence dans 15 minutes',
    body: `Ouvrez Xpert pour vérifier votre préparation à la réunion ${getMeetingProvider(reminder.url)}.`,
    urgency: 'normal'
  })
  notification.on('click', () => {
    const window = BrowserWindow.getAllWindows()[0]
    if (window && !window.isDestroyed()) {
      if (window.isMinimized()) {
        window.restore()
      }
      window.show()
      window.focus()
      window.webContents.send('meeting:reminder', reminder.url)
    }
  })
  notification.show()
}

function scheduleReminder(reminder: SavedMeetingReminder): void {
  const existing = reminderTimers.get(reminder.id)
  if (existing) {
    clearTimeout(existing)
  }
  const fireAt = reminder.startsAt - REMINDER_LEAD_TIME_MS
  const delay = Math.max(0, fireAt - Date.now())
  const timer =
    delay > MAX_TIMER_DELAY_MS
      ? setTimeout(() => scheduleReminder(reminder), MAX_TIMER_DELAY_MS)
      : setTimeout(() => {
          reminderTimers.delete(reminder.id)
          reminderClick(reminder)
          void updateMissionToolsData((data) => {
            data.reminders = data.reminders.filter(({ id }) => id !== reminder.id)
          }).catch((error: unknown) => {
            console.error('Unable to remove a completed meeting reminder', error)
          })
        }, delay)
  reminderTimers.set(reminder.id, timer)
}

function assertReminderInput(value: unknown): Omit<SavedMeetingReminder, 'id'> {
  if (typeof value !== 'object' || value === null) {
    throw new Error('Les informations du rappel ne sont pas valides.')
  }
  const record = value as Record<string, unknown>
  if (
    typeof record.startsAt !== 'number' ||
    !Number.isSafeInteger(record.startsAt) ||
    record.startsAt <= Date.now() + REMINDER_LEAD_TIME_MS ||
    record.startsAt > Date.now() + MAX_REMINDER_AGE_MS ||
    !isKnownMeetingUrl(record.url)
  ) {
    throw new Error(
      'Choisissez une réunion dans plus de 15 minutes et vérifiez que son lien Teams, Zoom, Google Meet ou Webex est reconnu.'
    )
  }
  return { startsAt: record.startsAt, url: record.url }
}

export async function registerTimeZoneHandlers(): Promise<void> {
  ipcMain.handle('timezones:get-data', async () => {
    await writeQueue
    return readMissionToolsData()
  })
  ipcMain.handle('timezones:save-clients', async (_event, value: unknown) => {
    const clients = assertClientCities(value)
    await updateMissionToolsData((data) => {
      data.clients = clients
    })
  })
  ipcMain.handle('timezones:schedule-reminder', async (_event, value: unknown) => {
    if (!Notification.isSupported()) {
      throw new Error(
        'Les notifications de bureau ne sont pas disponibles sur cet ordinateur. Activez les notifications Windows, puis réessayez.'
      )
    }
    const reminder = { id: randomUUID(), ...assertReminderInput(value) }
    await updateMissionToolsData((data) => {
      if (data.reminders.length >= 30) {
        throw new Error('Vous avez atteint la limite de 30 rappels enregistrés.')
      }
      data.reminders.push(reminder)
    })
    scheduleReminder(reminder)
    return reminder
  })
  ipcMain.handle('timezones:cancel-reminder', async (_event, value: unknown) => {
    if (typeof value !== 'string' || !/^[0-9a-f-]{36}$/i.test(value)) {
      throw new Error('Ce rappel n’est pas reconnu.')
    }
    await updateMissionToolsData((data) => {
      data.reminders = data.reminders.filter(({ id }) => id !== value)
    })
    const timer = reminderTimers.get(value)
    if (timer) {
      clearTimeout(timer)
      reminderTimers.delete(value)
    }
  })

  try {
    const data = await readMissionToolsData()
    if (!Notification.isSupported() && data.reminders.length > 0) {
      console.error(
        'Saved meeting reminders cannot be restored because desktop notifications are unavailable.'
      )
      return
    }
    data.reminders.forEach(scheduleReminder)
  } catch (error) {
    console.error('Unable to restore saved meeting reminders', error)
  }
}
