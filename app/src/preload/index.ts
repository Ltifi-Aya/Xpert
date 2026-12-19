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
import type { MeetingReadiness, MeetingSetting } from '../shared/meeting-readiness'
import { isKnownMeetingUrl } from '../shared/meetings'
import type { ClientCity, MissionToolsData, SavedMeetingReminder } from '../shared/timezones'
import type { UserPreferences } from '../shared/preferences'
import type { FeedbackInput, FeedbackRecord } from '../shared/feedback'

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
  openMeeting: (url: string): Promise<boolean> => ipcRenderer.invoke('meeting:open', url),
  checkMeetingReadiness: (): Promise<MeetingReadiness> => ipcRenderer.invoke('meeting:readiness'),
  openMeetingSetting: (setting: MeetingSetting): Promise<void> =>
    ipcRenderer.invoke('meeting:open-setting', setting),
  getMissionToolsData: (): Promise<MissionToolsData> => ipcRenderer.invoke('timezones:get-data'),
  saveClientCities: (clients: ClientCity[]): Promise<void> =>
    ipcRenderer.invoke('timezones:save-clients', clients),
  scheduleMeetingReminder: (
    reminder: Omit<SavedMeetingReminder, 'id'>
  ): Promise<SavedMeetingReminder> => ipcRenderer.invoke('timezones:schedule-reminder', reminder),
  cancelMeetingReminder: (id: string): Promise<void> =>
    ipcRenderer.invoke('timezones:cancel-reminder', id),
  onMeetingReminder: (callback: (url: string) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, value: unknown): void => {
      if (isKnownMeetingUrl(value)) {
        callback(value)
      }
    }
    ipcRenderer.on('meeting:reminder', listener)
    return () => ipcRenderer.removeListener('meeting:reminder', listener)
  },
  openSoftware: (softwareId: string): Promise<'opened' | 'not-installed' | 'cancelled'> =>
    ipcRenderer.invoke('software:open', softwareId),
  getAssistantStatus: (): Promise<AssistantStatusResult> => ipcRenderer.invoke('assistant:status'),
  askAssistant: (request: AssistantRequest): Promise<AssistantAnswerResult> =>
    ipcRenderer.invoke('assistant:ask', request),
  getUserPreferences: (): Promise<{ preferences: UserPreferences; version: string }> =>
    ipcRenderer.invoke('preferences:get'),
  saveUserPreferences: (preferences: UserPreferences): Promise<UserPreferences> =>
    ipcRenderer.invoke('preferences:save', preferences),
  getFeedback: (): Promise<FeedbackRecord[]> => ipcRenderer.invoke('feedback:get'),
  saveFeedback: (feedback: FeedbackInput): Promise<FeedbackRecord> =>
    ipcRenderer.invoke('feedback:save', feedback),
  exportFeedback: (): Promise<'saved' | 'cancelled'> => ipcRenderer.invoke('feedback:export')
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
