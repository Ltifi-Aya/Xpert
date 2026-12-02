import { BrowserWindow, dialog, ipcMain } from 'electron'
import {
  AssistantRequestValidationError,
  parseAssistantAnswer,
  parseAssistantStatus,
  validateAssistantRequest,
  type AssistantAnswer,
  type AssistantAnswerResult,
  type AssistantFailureCode,
  type AssistantProviderName,
  type AssistantStatusResult
} from '../../shared/assistant'
import { detectInstalledSoftwareIds } from './software'

const BACKEND_URL = 'http://127.0.0.1:8000'
const STATUS_TIMEOUT_MS = 5000
const ASK_TIMEOUT_MS = 30000
const consentedProviders = new Set<AssistantProviderName>()

type BackendResult = { ok: true; value: unknown } | { ok: false; code: AssistantFailureCode }

function providerLabel(provider: AssistantProviderName): string {
  const labels: Record<AssistantProviderName, string> = {
    mistral: 'Mistral',
    anthropic: 'Anthropic',
    openai: 'OpenAI'
  }
  return labels[provider]
}

function mapBackendFailure(statusCode: number, body: unknown): AssistantFailureCode {
  if (statusCode === 429) {
    return 'daily_limit'
  }
  if (statusCode === 504) {
    return 'timeout'
  }
  if (statusCode === 422) {
    return 'invalid_request'
  }
  if (typeof body === 'object' && body !== null && !Array.isArray(body)) {
    const detail = (body as Record<string, unknown>).detail
    if (typeof detail === 'object' && detail !== null && !Array.isArray(detail)) {
      const code = (detail as Record<string, unknown>).code
      if (code === 'daily_limit') {
        return 'daily_limit'
      }
      if (code === 'limit_unavailable') {
        return 'limit_unavailable'
      }
      if (code === 'no_connection') {
        return 'no_connection'
      }
      if (code === 'timeout') {
        return 'timeout'
      }
    }
  }
  return 'provider_unavailable'
}

async function requestBackend(
  path: string,
  init: RequestInit,
  timeoutMs: number
): Promise<BackendResult> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(`${BACKEND_URL}${path}`, {
      ...init,
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...init.headers }
    })
    let body: unknown
    try {
      body = await response.json()
    } catch (error) {
      if (!(error instanceof SyntaxError)) {
        throw error
      }
      return { ok: false, code: 'provider_unavailable' }
    }
    if (!response.ok) {
      return { ok: false, code: mapBackendFailure(response.status, body) }
    }
    return { ok: true, value: body }
  } catch (error) {
    if (error instanceof TypeError) {
      return { ok: false, code: 'backend_unavailable' }
    }
    if (error instanceof Error && error.name === 'AbortError') {
      return {
        ok: false,
        code: timeoutMs === ASK_TIMEOUT_MS ? 'timeout' : 'backend_unavailable'
      }
    }
    throw error
  } finally {
    clearTimeout(timeout)
  }
}

async function getStatus(): Promise<AssistantStatusResult> {
  const result = await requestBackend('/assistant/status', { method: 'GET' }, STATUS_TIMEOUT_MS)
  if (!result.ok) {
    return result
  }
  try {
    return { ok: true, status: parseAssistantStatus(result.value) }
  } catch (error) {
    if (error instanceof Error) {
      return { ok: false, code: 'provider_unavailable' }
    }
    throw error
  }
}

async function confirmOnlineRequest(
  event: Electron.IpcMainInvokeEvent,
  provider: AssistantProviderName
): Promise<boolean> {
  if (consentedProviders.has(provider)) {
    return true
  }
  const options = {
    type: 'warning' as const,
    title: 'Envoyer votre question à un service en ligne ?',
    message: `Votre question et les derniers messages seront envoyés à ${providerLabel(provider)}.`,
    detail:
      'N’y collez pas d’informations confidentielles. Xpert ne transmet ni vos fichiers ni vos mots de passe. Vous pouvez effacer la conversation dans l’application.',
    buttons: ['Envoyer ma question', 'Annuler'],
    defaultId: 1,
    cancelId: 1,
    noLink: true
  }
  const parent = BrowserWindow.fromWebContents(event.sender)
  const confirmation = parent
    ? await dialog.showMessageBox(parent, options)
    : await dialog.showMessageBox(options)
  if (confirmation.response !== 0) {
    return false
  }
  consentedProviders.add(provider)
  return true
}

async function askAssistant(
  event: Electron.IpcMainInvokeEvent,
  value: unknown
): Promise<AssistantAnswerResult> {
  let request
  try {
    request = validateAssistantRequest(value)
  } catch (error) {
    if (error instanceof AssistantRequestValidationError) {
      return { ok: false, code: 'invalid_request' }
    }
    throw error
  }

  const status = await getStatus()
  if (!status.ok) {
    return status
  }
  if (
    status.status.mode === 'live' &&
    status.status.provider !== null &&
    !(await confirmOnlineRequest(event, status.status.provider))
  ) {
    return { ok: false, code: 'consent_declined' }
  }

  let detectedSoftware: string[]
  try {
    detectedSoftware = detectInstalledSoftwareIds()
  } catch (error) {
    console.error('Unable to detect supported software for the AI assistant', error)
    return { ok: false, code: 'software_detection_failed' }
  }

  const result = await requestBackend(
    '/assistant/ask',
    {
      method: 'POST',
      body: JSON.stringify({ ...request, detectedSoftware })
    },
    ASK_TIMEOUT_MS
  )
  if (!result.ok) {
    return result
  }
  try {
    const response: AssistantAnswer = parseAssistantAnswer(result.value)
    return { ok: true, response }
  } catch (error) {
    if (error instanceof Error) {
      return { ok: false, code: 'provider_unavailable' }
    }
    throw error
  }
}

export function registerAssistantHandlers(): void {
  ipcMain.handle('assistant:status', () => getStatus())
  ipcMain.handle('assistant:ask', (event, value: unknown) => askAssistant(event, value))
}
