import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Notification,
  safeStorage,
  type MessageBoxOptions
} from 'electron'
import { readFile, mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type {
  TrustedActionResult,
  TrustedContact,
  TrustedEvent,
  TrustedInvitation,
  TrustedServiceInfo
} from '../../shared/trusted-contacts'

type StoredCredentials = {
  caregiver?: { token: string; expiresAt: string; email: string }
  deviceToken?: string
}

type AccountResponse = {
  token: string
  expiresAt: string
  email: string
}

const LOCAL_BACKEND_URL = 'http://127.0.0.1:8000'
const REQUEST_TIMEOUT_MS = 10000
const ENCRYPTED_CREDENTIALS_FILE = 'trusted-contacts.enc'
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const serviceConsent = new Set<string>()

let trustedSocket: WebSocket | null = null
let trustedSocketRole: 'caregiver' | 'device' | null = null
const intentionallyClosedSockets = new WeakSet<WebSocket>()

class TrustedContactsError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function errorMessage(error: unknown): string {
  if (error instanceof TrustedContactsError) {
    return error.message
  }
  console.error('Trusted contacts operation failed', error)
  return 'Une erreur inattendue a empêché cette opération. Réessayez.'
}

async function resultOf<T>(operation: () => Promise<T>): Promise<TrustedActionResult<T>> {
  try {
    return { ok: true, value: await operation() }
  } catch (error) {
    return { ok: false, message: errorMessage(error) }
  }
}

function backendOrigin(): URL {
  const configuredUrl = process.env.XPERT_BACKEND_URL?.trim() || LOCAL_BACKEND_URL
  let url: URL
  try {
    url = new URL(configuredUrl)
  } catch {
    throw new TrustedContactsError('L’adresse du service Xpert est invalide.')
  }
  const localHost = ['127.0.0.1', 'localhost', '::1'].includes(url.hostname)
  const developmentHttp = !app.isPackaged && url.protocol === 'http:' && localHost
  if (
    (url.protocol !== 'https:' && !developmentHttp) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw new TrustedContactsError(
      'Le service Xpert doit utiliser HTTPS. Seul le serveur local peut utiliser HTTP.'
    )
  }
  return url
}

function trustedServiceInfo(): TrustedServiceInfo {
  const url = backendOrigin()
  const signalingUrl = new URL(url)
  signalingUrl.protocol = signalingUrl.protocol === 'https:' ? 'wss:' : 'ws:'
  signalingUrl.pathname = '/ws/help'
  return {
    origin: url.origin,
    signalingUrl: signalingUrl.toString(),
    localOnly: ['127.0.0.1', 'localhost', '::1'].includes(url.hostname)
  }
}

function credentialsPath(): string {
  return join(app.getPath('userData'), ENCRYPTED_CREDENTIALS_FILE)
}

function assertSecureStorage(): void {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new TrustedContactsError(
      'Le stockage chiffré est indisponible. Aucun jeton ne sera enregistré sur cet appareil.'
    )
  }
}

async function readCredentials(): Promise<StoredCredentials> {
  assertSecureStorage()
  let encrypted: Buffer
  try {
    encrypted = await readFile(credentialsPath())
  } catch (error) {
    if (isRecord(error) && error.code === 'ENOENT') {
      return {}
    }
    throw new TrustedContactsError(
      'Les identifiants enregistrés sont illisibles. Réessayez ou reconnectez-vous.'
    )
  }

  try {
    const value: unknown = JSON.parse(safeStorage.decryptString(encrypted))
    if (!isRecord(value)) {
      throw new Error('Invalid credentials.')
    }
    const credentials: StoredCredentials = {}
    if (value.caregiver !== undefined) {
      if (
        !isRecord(value.caregiver) ||
        typeof value.caregiver.token !== 'string' ||
        value.caregiver.token.length < 32 ||
        typeof value.caregiver.expiresAt !== 'string' ||
        Number.isNaN(Date.parse(value.caregiver.expiresAt)) ||
        typeof value.caregiver.email !== 'string'
      ) {
        throw new Error('Invalid caregiver session.')
      }
      credentials.caregiver = {
        token: value.caregiver.token,
        expiresAt: value.caregiver.expiresAt,
        email: value.caregiver.email
      }
    }
    if (value.deviceToken !== undefined) {
      if (typeof value.deviceToken !== 'string' || value.deviceToken.length < 32) {
        throw new Error('Invalid device credential.')
      }
      credentials.deviceToken = value.deviceToken
    }
    return credentials
  } catch {
    throw new TrustedContactsError(
      'Les identifiants chiffrés ne peuvent pas être lus. Reconnectez-vous ou réappairez cet appareil.'
    )
  }
}

async function writeCredentials(credentials: StoredCredentials): Promise<void> {
  assertSecureStorage()
  const directory = app.getPath('userData')
  const target = credentialsPath()
  const temporary = `${target}.${process.pid}.tmp`
  await mkdir(directory, { recursive: true })
  try {
    await writeFile(temporary, safeStorage.encryptString(JSON.stringify(credentials)))
    await rename(temporary, target)
  } catch {
    try {
      await rm(temporary, { force: true })
    } catch (cleanupError) {
      console.error('Unable to remove encrypted credential temporary file', cleanupError)
    }
    throw new TrustedContactsError(
      'Impossible d’enregistrer les identifiants de façon chiffrée. Aucun jeton n’a été conservé.'
    )
  }
}

function requireRecord(value: unknown, message: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new TrustedContactsError(message)
  }
  return value
}

function validateCredentials(value: unknown): { email: string; password: string } {
  const record = requireRecord(value, 'Les identifiants saisis ne sont pas valides.')
  if (
    typeof record.email !== 'string' ||
    typeof record.password !== 'string' ||
    record.password.length < 12 ||
    record.password.length > 128
  ) {
    throw new TrustedContactsError(
      'Saisissez une adresse e-mail et un mot de passe de 12 à 128 caractères.'
    )
  }
  const email = record.email.trim().toLowerCase()
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new TrustedContactsError('Saisissez une adresse e-mail valide.')
  }
  return { email, password: record.password }
}

function validateAccountResponse(value: unknown): AccountResponse {
  const record = requireRecord(value, 'Le service a renvoyé une réponse invalide.')
  if (
    typeof record.token !== 'string' ||
    record.token.length < 32 ||
    typeof record.expiresAt !== 'string' ||
    Number.isNaN(Date.parse(record.expiresAt)) ||
    typeof record.email !== 'string'
  ) {
    throw new TrustedContactsError('Le service a renvoyé une réponse de connexion invalide.')
  }
  return {
    token: record.token,
    expiresAt: record.expiresAt,
    email: record.email
  }
}

function backendMessage(value: unknown): string | null {
  if (!isRecord(value)) {
    return null
  }
  const detail = value.detail
  if (typeof detail === 'string') {
    return detail
  }
  if (isRecord(detail) && typeof detail.message === 'string') {
    return detail.message
  }
  return null
}

async function backendRequest(
  path: string,
  method: 'GET' | 'POST' | 'DELETE',
  body?: unknown,
  token?: string
): Promise<unknown> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  const headers: Record<string, string> = {}
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  try {
    const response = await fetch(new URL(path, backendOrigin()), {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      redirect: 'error',
      signal: controller.signal
    })
    if (response.status === 204) {
      if (!response.ok) {
        throw new TrustedContactsError('Le service Xpert n’a pas terminé cette opération.')
      }
      return null
    }
    let responseBody: unknown
    try {
      responseBody = await response.json()
    } catch {
      throw new TrustedContactsError('Le service Xpert a renvoyé une réponse illisible.')
    }
    if (!response.ok) {
      throw new TrustedContactsError(
        backendMessage(responseBody) ??
          'Le service Xpert n’a pas pu terminer cette opération. Vérifiez les informations et réessayez.'
      )
    }
    return responseBody
  } catch (error) {
    if (error instanceof TrustedContactsError) {
      throw error
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw new TrustedContactsError('Le service Xpert met trop de temps à répondre. Réessayez.')
    }
    if (error instanceof TypeError) {
      throw new TrustedContactsError(
        'Impossible de joindre le service Xpert. Vérifiez votre connexion et que le serveur est disponible.'
      )
    }
    throw error
  } finally {
    clearTimeout(timeout)
  }
}

async function confirmServiceTransmission(
  event: Electron.IpcMainInvokeEvent,
  purpose: 'account' | 'pairing' | 'contacts' | 'monitoring' | 'help',
  alwaysAsk = false
): Promise<void> {
  const origin = backendOrigin().origin
  const consentKey = `${origin}:${purpose}`
  if (!alwaysAsk && serviceConsent.has(consentKey)) {
    return
  }
  const descriptions = {
    account:
      'Votre adresse e-mail et votre mot de passe seront envoyés au service Xpert pour créer un compte ou vous connecter.',
    pairing:
      'Le code d’invitation et un identifiant de cet appareil seront envoyés au service Xpert pour appairer votre appareil.',
    contacts:
      'Votre jeton d’appareil et votre demande seront envoyés au service Xpert pour consulter ou modifier vos proches.',
    monitoring:
      'Votre jeton de connexion sera envoyé au service Xpert pour recevoir les demandes d’aide en temps réel.',
    help: 'Une demande d’aide et l’identifiant de cet appareil seront envoyés au service Xpert. La vidéo d’écran n’est pas envoyée au serveur.'
  }
  const options: MessageBoxOptions = {
    type: 'warning',
    title: 'Confirmer l’envoi au service Xpert',
    message: descriptions[purpose],
    detail: `Service destinataire : ${origin}. Le partage d’écran ne commence qu’après votre confirmation native séparée.`,
    buttons: ['Continuer', 'Annuler'],
    defaultId: 1,
    cancelId: 1,
    noLink: true
  }
  const parent = BrowserWindow.fromWebContents(event.sender)
  const confirmation = parent
    ? await dialog.showMessageBox(parent, options)
    : await dialog.showMessageBox(options)
  if (confirmation.response !== 0) {
    throw new TrustedContactsError('Envoi annulé. Aucune demande n’a été transmise.')
  }
  if (!alwaysAsk) {
    serviceConsent.add(consentKey)
  }
}

async function storeAccountSession(value: unknown): Promise<{ email: string; expiresAt: string }> {
  const response = validateAccountResponse(value)
  const credentials = await readCredentials()
  try {
    await writeCredentials({
      ...credentials,
      caregiver: {
        token: response.token,
        expiresAt: response.expiresAt,
        email: response.email
      }
    })
  } catch (error) {
    try {
      await backendRequest('/trusted/auth/logout', 'POST', undefined, response.token)
    } catch (revokeError) {
      console.error('Unable to revoke an unstored trusted-contact session', revokeError)
    }
    throw error
  }
  return { email: response.email, expiresAt: response.expiresAt }
}

function validateContact(value: unknown): TrustedContact {
  const record = requireRecord(value, 'La liste de vos proches est invalide.')
  if (
    typeof record.id !== 'string' ||
    !UUID_PATTERN.test(record.id) ||
    typeof record.email !== 'string' ||
    typeof record.createdAt !== 'string'
  ) {
    throw new TrustedContactsError('Le service a renvoyé une fiche de proche invalide.')
  }
  return { id: record.id, email: record.email, createdAt: record.createdAt }
}

function validateTrustedEvent(value: unknown): TrustedEvent | null {
  if (!isRecord(value) || typeof value.type !== 'string') {
    return null
  }
  if (
    value.type === 'help_request' &&
    typeof value.requestId === 'string' &&
    UUID_PATTERN.test(value.requestId) &&
    typeof value.deviceLabel === 'string' &&
    typeof value.expiresAt === 'string'
  ) {
    return {
      type: 'help_request',
      requestId: value.requestId,
      deviceLabel: value.deviceLabel,
      expiresAt: value.expiresAt
    }
  }
  if (
    value.type === 'request_accepted' &&
    typeof value.requestId === 'string' &&
    UUID_PATTERN.test(value.requestId) &&
    typeof value.caregiverEmail === 'string'
  ) {
    return {
      type: 'request_accepted',
      requestId: value.requestId,
      caregiverEmail: value.caregiverEmail
    }
  }
  if (
    value.type === 'session_ready' &&
    typeof value.requestId === 'string' &&
    UUID_PATTERN.test(value.requestId) &&
    typeof value.code === 'string' &&
    /^\d{6}$/.test(value.code) &&
    typeof value.caregiverEmail === 'string'
  ) {
    return {
      type: 'session_ready',
      requestId: value.requestId,
      code: value.code,
      caregiverEmail: value.caregiverEmail
    }
  }
  if (
    ['cancelled', 'expired', 'request_session_ready'].includes(value.type) &&
    typeof value.requestId === 'string' &&
    UUID_PATTERN.test(value.requestId)
  ) {
    return {
      type: value.type as 'cancelled' | 'expired' | 'request_session_ready',
      requestId: value.requestId
    }
  }
  if (
    value.type === 'error' &&
    typeof value.code === 'string' &&
    typeof value.message === 'string'
  ) {
    return {
      type: 'error',
      code: value.code,
      message: value.message,
      ...(typeof value.requestId === 'string' && UUID_PATTERN.test(value.requestId)
        ? { requestId: value.requestId }
        : {})
    }
  }
  return null
}

function publishTrustedEvent(event: TrustedEvent): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send('trusted:event', event)
    }
  }
}

function notifyIncomingHelp(event: Extract<TrustedEvent, { type: 'help_request' }>): void {
  if (!Notification.isSupported()) {
    publishTrustedEvent({
      type: 'error',
      code: 'notifications_unavailable',
      requestId: event.requestId,
      message:
        'Les notifications Windows ne sont pas disponibles. La demande reste visible dans Xpert.'
    })
    return
  }
  try {
    const notification = new Notification({
      title: 'Nouvelle demande d’aide',
      body: `${event.deviceLabel} demande votre aide.`
    })
    notification.on('click', () => {
      const window = BrowserWindow.getAllWindows()[0]
      if (window) {
        if (window.isMinimized()) {
          window.restore()
        }
        window.show()
        window.focus()
        window.webContents.send('trusted:open-help')
      }
    })
    notification.show()
  } catch (error) {
    console.error('Unable to display a trusted-contact notification', error)
    publishTrustedEvent({
      type: 'error',
      code: 'notifications_unavailable',
      requestId: event.requestId,
      message:
        'La notification Windows n’a pas pu être affichée. La demande reste visible dans Xpert.'
    })
  }
}

function closeTrustedSocket(): void {
  if (trustedSocket) {
    intentionallyClosedSockets.add(trustedSocket)
  }
  trustedSocket?.close()
  trustedSocket = null
  trustedSocketRole = null
}

async function connectTrustedEvents(role: 'caregiver' | 'device'): Promise<void> {
  if (role !== 'caregiver' && role !== 'device') {
    throw new TrustedContactsError('Le type de connexion demandé n’est pas valide.')
  }
  const credentials = await readCredentials()
  const token = role === 'caregiver' ? credentials.caregiver?.token : credentials.deviceToken
  if (!token) {
    throw new TrustedContactsError(
      role === 'caregiver'
        ? 'Connectez-vous à votre compte aidant avant de recevoir les demandes.'
        : 'Ajoutez d’abord un proche avec un code d’invitation.'
    )
  }
  if (trustedSocket?.readyState === WebSocket.OPEN && trustedSocketRole === role) {
    return
  }
  closeTrustedSocket()
  const endpoint = backendOrigin()
  endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:'
  endpoint.pathname = '/trusted/ws'
  endpoint.search = ''
  endpoint.hash = ''
  const socket = new WebSocket(endpoint)
  trustedSocket = socket
  trustedSocketRole = role

  await new Promise<void>((resolve, reject) => {
    let authenticated = false
    const timeout = setTimeout(() => {
      socket.close()
      reject(new TrustedContactsError('Le service Xpert ne répond pas. Réessayez.'))
    }, REQUEST_TIMEOUT_MS)

    socket.addEventListener('open', () => {
      socket.send(JSON.stringify({ role, token }))
    })
    socket.addEventListener('message', (messageEvent) => {
      let raw: unknown
      try {
        raw = JSON.parse(String(messageEvent.data))
      } catch {
        socket.close()
        clearTimeout(timeout)
        reject(new TrustedContactsError('Le service Xpert a envoyé un message illisible.'))
        return
      }
      if (!isRecord(raw)) {
        return
      }
      if (!authenticated) {
        if (raw.type === 'authenticated') {
          authenticated = true
          clearTimeout(timeout)
          resolve()
          return
        }
        if (raw.type === 'error' && typeof raw.message === 'string') {
          socket.close()
          clearTimeout(timeout)
          reject(new TrustedContactsError(raw.message))
          return
        }
        return
      }
      const trustedEvent = validateTrustedEvent(raw)
      if (trustedEvent) {
        if (trustedEvent.type === 'help_request' && role === 'caregiver') {
          notifyIncomingHelp(trustedEvent)
        }
        publishTrustedEvent(trustedEvent)
      }
    })
    socket.addEventListener('error', () => {
      if (!authenticated) {
        clearTimeout(timeout)
        reject(
          new TrustedContactsError(
            'Impossible de joindre le service Xpert. Vérifiez votre connexion et que le serveur est disponible.'
          )
        )
      }
    })
    socket.addEventListener('close', () => {
      if (trustedSocket === socket) {
        trustedSocket = null
        trustedSocketRole = null
      }
      if (!authenticated) {
        clearTimeout(timeout)
        reject(new TrustedContactsError('La connexion au service Xpert a été interrompue.'))
      } else if (!intentionallyClosedSockets.has(socket)) {
        publishTrustedEvent({
          type: 'error',
          code: 'connection_lost',
          message: 'La connexion au service Xpert a été interrompue.'
        })
      }
    })
  })
}

async function startTrustedEvents(
  event: Electron.IpcMainInvokeEvent,
  role: 'caregiver' | 'device'
): Promise<void> {
  await confirmServiceTransmission(event, 'monitoring')
  await connectTrustedEvents(role)
}

export function registerTrustedContactsHandlers(): void {
  ipcMain.handle('trusted:service-info', () => resultOf(async () => trustedServiceInfo()))

  ipcMain.handle('trusted:register', (event, value: unknown) =>
    resultOf(async () => {
      await confirmServiceTransmission(event, 'account')
      assertSecureStorage()
      const credentials = validateCredentials(value)
      const response = await backendRequest('/trusted/auth/register', 'POST', credentials)
      return storeAccountSession(response)
    })
  )

  ipcMain.handle('trusted:login', (event, value: unknown) =>
    resultOf(async () => {
      await confirmServiceTransmission(event, 'account')
      assertSecureStorage()
      const credentials = validateCredentials(value)
      const response = await backendRequest('/trusted/auth/login', 'POST', credentials)
      return storeAccountSession(response)
    })
  )

  ipcMain.handle('trusted:logout', (event) =>
    resultOf(async () => {
      await confirmServiceTransmission(event, 'account')
      const credentials = await readCredentials()
      if (!credentials.caregiver) {
        throw new TrustedContactsError('Aucun compte aidant n’est actuellement connecté.')
      }
      await backendRequest('/trusted/auth/logout', 'POST', undefined, credentials.caregiver.token)
      await writeCredentials({ ...credentials, caregiver: undefined })
      if (trustedSocketRole === 'caregiver') {
        closeTrustedSocket()
      }
      return null
    })
  )

  ipcMain.handle('trusted:local-status', () =>
    resultOf(async () => {
      const credentials = await readCredentials()
      return {
        hasDeviceToken: Boolean(credentials.deviceToken),
        caregiverEmail: credentials.caregiver?.email ?? null
      }
    })
  )

  ipcMain.handle('trusted:caregiver-status', (event) =>
    resultOf(async () => {
      const credentials = await readCredentials()
      if (!credentials.caregiver) {
        return null
      }
      await confirmServiceTransmission(event, 'account')
      const response = await backendRequest(
        '/trusted/auth/me',
        'GET',
        undefined,
        credentials.caregiver.token
      )
      return validateAccountEmail(response)
    })
  )

  ipcMain.handle('trusted:create-invitation', (event) =>
    resultOf(async () => {
      await confirmServiceTransmission(event, 'contacts')
      const credentials = await readCredentials()
      if (!credentials.caregiver) {
        throw new TrustedContactsError('Connectez-vous pour créer une invitation.')
      }
      const response = requireRecord(
        await backendRequest('/trusted/invitations', 'POST', {}, credentials.caregiver.token),
        'Le service n’a pas renvoyé de code d’invitation.'
      )
      if (
        typeof response.id !== 'string' ||
        typeof response.code !== 'string' ||
        typeof response.expiresAt !== 'string'
      ) {
        throw new TrustedContactsError('Le service a renvoyé un code d’invitation invalide.')
      }
      return {
        id: response.id,
        code: response.code,
        expiresAt: response.expiresAt
      } satisfies TrustedInvitation
    })
  )

  ipcMain.handle('trusted:pair-device', (event, value: unknown) =>
    resultOf(async () => {
      await confirmServiceTransmission(event, 'pairing')
      assertSecureStorage()
      const record = requireRecord(value, 'Le code d’invitation est invalide.')
      if (typeof record.code !== 'string' || !/^[A-Za-z0-9_-]{10,64}$/.test(record.code)) {
        throw new TrustedContactsError('Saisissez le code d’invitation reçu de votre proche.')
      }
      const label =
        typeof record.deviceLabel === 'string'
          ? record.deviceLabel.trim().replace(/\s+/g, ' ').slice(0, 80)
          : ''
      if (!label) {
        throw new TrustedContactsError('Donnez un nom à cet appareil.')
      }
      const credentials = await readCredentials()
      const response = requireRecord(
        await backendRequest(
          '/trusted/pair',
          'POST',
          { code: record.code, deviceLabel: label },
          credentials.deviceToken
        ),
        'Le service n’a pas terminé l’appairage.'
      )
      if (response.deviceToken !== null && typeof response.deviceToken !== 'string') {
        throw new TrustedContactsError('Le service a renvoyé un jeton d’appareil invalide.')
      }
      const deviceToken = response.deviceToken ?? credentials.deviceToken
      if (typeof deviceToken !== 'string') {
        throw new TrustedContactsError('Le service n’a pas fourni de jeton pour cet appareil.')
      }
      await writeCredentials({ ...credentials, deviceToken })
      const contact = validateContact(response.contact)
      return contact
    })
  )

  ipcMain.handle('trusted:list-contacts', (event) =>
    resultOf(async () => {
      await confirmServiceTransmission(event, 'contacts')
      const credentials = await readCredentials()
      if (!credentials.deviceToken) {
        throw new TrustedContactsError('Ajoutez un proche avant d’ouvrir cette liste.')
      }
      const response = await backendRequest(
        '/trusted/contacts',
        'GET',
        undefined,
        credentials.deviceToken
      )
      if (!Array.isArray(response)) {
        throw new TrustedContactsError('Le service a renvoyé une liste de proches invalide.')
      }
      return response.map(validateContact)
    })
  )

  ipcMain.handle('trusted:remove-contact', (event, value: unknown) =>
    resultOf(async () => {
      await confirmServiceTransmission(event, 'contacts')
      if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
        throw new TrustedContactsError('Le proche sélectionné n’est pas valide.')
      }
      const credentials = await readCredentials()
      if (!credentials.deviceToken) {
        throw new TrustedContactsError('Cet appareil n’est pas appairé.')
      }
      await backendRequest(
        `/trusted/contacts/${value}`,
        'DELETE',
        undefined,
        credentials.deviceToken
      )
      return null
    })
  )

  ipcMain.handle('trusted:revoke-device', (event) =>
    resultOf(async () => {
      await confirmServiceTransmission(event, 'contacts')
      const credentials = await readCredentials()
      if (!credentials.deviceToken) {
        throw new TrustedContactsError('Cet appareil n’est pas appairé.')
      }
      await backendRequest('/trusted/device/revoke', 'POST', {}, credentials.deviceToken)
      await writeCredentials({ ...credentials, deviceToken: undefined })
      if (trustedSocketRole === 'device') {
        closeTrustedSocket()
      }
      return null
    })
  )

  ipcMain.handle('trusted:create-help-request', (event) =>
    resultOf(async () => {
      await confirmServiceTransmission(event, 'help', true)
      const credentials = await readCredentials()
      if (!credentials.deviceToken) {
        throw new TrustedContactsError('Ajoutez d’abord un proche dans « Mes proches ».')
      }
      await connectTrustedEvents('device')
      const response = requireRecord(
        await backendRequest('/trusted/help-requests', 'POST', {}, credentials.deviceToken),
        'Le service n’a pas créé votre demande d’aide.'
      )
      if (typeof response.id !== 'string' || !UUID_PATTERN.test(response.id)) {
        throw new TrustedContactsError('Le service a renvoyé une demande d’aide invalide.')
      }
      return { id: response.id }
    })
  )

  ipcMain.handle('trusted:cancel-help-request', (_event, requestId: unknown) =>
    resultOf(async () => {
      if (typeof requestId !== 'string' || !UUID_PATTERN.test(requestId)) {
        throw new TrustedContactsError('La demande à annuler n’est pas valide.')
      }
      const credentials = await readCredentials()
      if (!credentials.deviceToken) {
        throw new TrustedContactsError('Cet appareil n’est pas appairé.')
      }
      await backendRequest(
        `/trusted/help-requests/${requestId}/cancel`,
        'POST',
        {},
        credentials.deviceToken
      )
      return null
    })
  )

  ipcMain.handle('trusted:attach-session-code', (_event, requestId: unknown, code: unknown) =>
    resultOf(async () => {
      if (
        typeof requestId !== 'string' ||
        !UUID_PATTERN.test(requestId) ||
        typeof code !== 'string' ||
        !/^\d{6}$/.test(code)
      ) {
        throw new TrustedContactsError('Les informations de connexion ne sont pas valides.')
      }
      const credentials = await readCredentials()
      if (!credentials.deviceToken) {
        throw new TrustedContactsError('Cet appareil n’est pas appairé.')
      }
      await backendRequest(
        `/trusted/help-requests/${requestId}/session-code`,
        'POST',
        { code },
        credentials.deviceToken
      )
      return null
    })
  )

  ipcMain.handle('trusted:accept-help-request', (_event, requestId: unknown) =>
    resultOf(async () => {
      if (typeof requestId !== 'string' || !UUID_PATTERN.test(requestId)) {
        throw new TrustedContactsError('La demande d’aide sélectionnée n’est pas valide.')
      }
      const credentials = await readCredentials()
      if (!credentials.caregiver) {
        throw new TrustedContactsError('Connectez-vous pour accepter une demande.')
      }
      await backendRequest(
        `/trusted/help-requests/${requestId}/accept`,
        'POST',
        {},
        credentials.caregiver.token
      )
      return null
    })
  )

  ipcMain.handle('trusted:start-events', (event, role: unknown) =>
    resultOf(async () => {
      if (role !== 'caregiver' && role !== 'device') {
        throw new TrustedContactsError('Le type de connexion demandé n’est pas valide.')
      }
      await startTrustedEvents(event, role)
      return null
    })
  )

  ipcMain.handle('trusted:stop-events', () => {
    closeTrustedSocket()
  })
}

function validateAccountEmail(value: unknown): { email: string } {
  const record = requireRecord(value, 'Le service a renvoyé une réponse de compte invalide.')
  if (typeof record.email !== 'string') {
    throw new TrustedContactsError('Le service a renvoyé une adresse e-mail invalide.')
  }
  return { email: record.email }
}
