import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  ChosenDocument,
  CompressionMode,
  CompressionOutcome,
  CompressionProgress,
  MergedDocument,
  TranslationGuidanceOutcome,
  WordConversionResult,
  WordGuidanceOutcome
} from '../shared/types'
import type {
  AssistantAnswerResult,
  AssistantRequest,
  AssistantStatusResult
} from '../shared/assistant'
import type {
  TrustedActionResult,
  TrustedContact,
  TrustedEvent,
  TrustedInvitation,
  TrustedServiceInfo
} from '../shared/trusted-contacts'

function isCompressionProgress(value: unknown): value is CompressionProgress {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const record = value as Record<string, unknown>
  if (record.kind === 'page') {
    return (
      Number.isInteger(record.pageNumber) &&
      (record.pageNumber as number) > 0 &&
      Number.isInteger(record.pageCount) &&
      (record.pageCount as number) >= (record.pageNumber as number)
    )
  }
  if (record.kind === 'image') {
    return (
      Number.isInteger(record.imageNumber) &&
      (record.imageNumber as number) > 0 &&
      Number.isInteger(record.imageCount) &&
      (record.imageCount as number) >= (record.imageNumber as number)
    )
  }
  return false
}

function isTrustedEvent(value: unknown): value is TrustedEvent {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false
  }
  const record = value as Record<string, unknown>
  if (
    record.type === 'help_request' &&
    typeof record.requestId === 'string' &&
    typeof record.deviceLabel === 'string' &&
    typeof record.expiresAt === 'string'
  ) {
    return true
  }
  if (
    record.type === 'request_accepted' &&
    typeof record.requestId === 'string' &&
    typeof record.caregiverEmail === 'string'
  ) {
    return true
  }
  if (
    record.type === 'session_ready' &&
    typeof record.requestId === 'string' &&
    typeof record.code === 'string' &&
    typeof record.caregiverEmail === 'string' &&
    /^\d{6}$/.test(record.code)
  ) {
    return true
  }
  if (
    ['cancelled', 'expired', 'request_session_ready'].includes(String(record.type)) &&
    typeof record.requestId === 'string'
  ) {
    return true
  }
  return (
    record.type === 'error' && typeof record.code === 'string' && typeof record.message === 'string'
  )
}

// Custom APIs for renderer.
// Every function here is a door the renderer is allowed to knock on.
// Nothing else of the computer is reachable from the window.
const api = {
  chooseDocument: (): Promise<ChosenDocument | null> => ipcRenderer.invoke('doc:choose'),
  choosePdfDocument: (): Promise<ChosenDocument | null> => ipcRenderer.invoke('doc:choose-pdf'),
  choosePdfDocuments: (): Promise<ChosenDocument[]> => ipcRenderer.invoke('doc:choose-pdfs'),
  chooseWordDocument: (): Promise<ChosenDocument | null> => ipcRenderer.invoke('doc:choose-word'),
  isWordInstalled: (): Promise<boolean> => ipcRenderer.invoke('doc:word-installed'),
  convertWordDocument: (filePath: string): Promise<WordConversionResult> =>
    ipcRenderer.invoke('doc:convert-word', filePath),
  guideWordConversion: (filePath: string): Promise<WordGuidanceOutcome> =>
    ipcRenderer.invoke('doc:guide-word', filePath),
  guideDocumentTranslation: (filePath: string): Promise<TranslationGuidanceOutcome> =>
    ipcRenderer.invoke('doc:guide-translation', filePath),
  mergePdfDocuments: (filePaths: string[]): Promise<MergedDocument> =>
    ipcRenderer.invoke('doc:merge', filePaths),
  compressDocument: (mode: CompressionMode, filePath: string): Promise<CompressionOutcome> =>
    ipcRenderer.invoke('doc:compress', mode, filePath),
  onCompressionProgress: (callback: (progress: CompressionProgress) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, value: unknown): void => {
      if (isCompressionProgress(value)) {
        callback(value)
      }
    }
    ipcRenderer.on('doc:compression-progress', listener)
    return () => ipcRenderer.removeListener('doc:compression-progress', listener)
  },
  openDocument: (filePath: string): Promise<string> => ipcRenderer.invoke('doc:open', filePath),
  revealDocument: (filePath: string): Promise<void> => ipcRenderer.invoke('doc:reveal', filePath),
  confirmScreenShare: (helperName: string): Promise<boolean> =>
    ipcRenderer.invoke('help:confirm-screen-share', helperName),
  registerTrustedCaregiver: (
    email: string,
    password: string
  ): Promise<TrustedActionResult<{ email: string; expiresAt: string }>> =>
    ipcRenderer.invoke('trusted:register', { email, password }),
  loginTrustedCaregiver: (
    email: string,
    password: string
  ): Promise<TrustedActionResult<{ email: string; expiresAt: string }>> =>
    ipcRenderer.invoke('trusted:login', { email, password }),
  logoutTrustedCaregiver: (): Promise<TrustedActionResult<null>> =>
    ipcRenderer.invoke('trusted:logout'),
  getTrustedLocalStatus: (): Promise<
    TrustedActionResult<{ hasDeviceToken: boolean; caregiverEmail: string | null }>
  > => ipcRenderer.invoke('trusted:local-status'),
  getTrustedServiceInfo: (): Promise<TrustedActionResult<TrustedServiceInfo>> =>
    ipcRenderer.invoke('trusted:service-info'),
  getTrustedCaregiverStatus: (): Promise<TrustedActionResult<{ email: string } | null>> =>
    ipcRenderer.invoke('trusted:caregiver-status'),
  createTrustedInvitation: (): Promise<TrustedActionResult<TrustedInvitation>> =>
    ipcRenderer.invoke('trusted:create-invitation'),
  pairTrustedDevice: (
    code: string,
    deviceLabel: string
  ): Promise<TrustedActionResult<TrustedContact>> =>
    ipcRenderer.invoke('trusted:pair-device', { code, deviceLabel }),
  listTrustedContacts: (): Promise<TrustedActionResult<TrustedContact[]>> =>
    ipcRenderer.invoke('trusted:list-contacts'),
  removeTrustedContact: (contactId: string): Promise<TrustedActionResult<null>> =>
    ipcRenderer.invoke('trusted:remove-contact', contactId),
  revokeTrustedDevice: (): Promise<TrustedActionResult<null>> =>
    ipcRenderer.invoke('trusted:revoke-device'),
  createTrustedHelpRequest: (): Promise<TrustedActionResult<{ id: string }>> =>
    ipcRenderer.invoke('trusted:create-help-request'),
  cancelTrustedHelpRequest: (requestId: string): Promise<TrustedActionResult<null>> =>
    ipcRenderer.invoke('trusted:cancel-help-request', requestId),
  attachTrustedSessionCode: (requestId: string, code: string): Promise<TrustedActionResult<null>> =>
    ipcRenderer.invoke('trusted:attach-session-code', requestId, code),
  acceptTrustedHelpRequest: (requestId: string): Promise<TrustedActionResult<null>> =>
    ipcRenderer.invoke('trusted:accept-help-request', requestId),
  startTrustedEvents: (role: 'caregiver' | 'device'): Promise<TrustedActionResult<null>> =>
    ipcRenderer.invoke('trusted:start-events', role),
  stopTrustedEvents: (): Promise<void> => ipcRenderer.invoke('trusted:stop-events'),
  onTrustedEvent: (callback: (event: TrustedEvent) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, value: unknown): void => {
      if (isTrustedEvent(value)) {
        callback(value)
      }
    }
    ipcRenderer.on('trusted:event', listener)
    return () => ipcRenderer.removeListener('trusted:event', listener)
  },
  onTrustedOpenHelp: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on('trusted:open-help', listener)
    return () => ipcRenderer.removeListener('trusted:open-help', listener)
  },
  openMeeting: (url: string): Promise<boolean> => ipcRenderer.invoke('meeting:open', url),
  openSoftware: (softwareId: string): Promise<'opened' | 'not-installed' | 'cancelled'> =>
    ipcRenderer.invoke('software:open', softwareId),
  getAssistantStatus: (): Promise<AssistantStatusResult> => ipcRenderer.invoke('assistant:status'),
  askAssistant: (request: AssistantRequest): Promise<AssistantAnswerResult> =>
    ipcRenderer.invoke('assistant:ask', request)
}

export type XpertApi = typeof api

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
