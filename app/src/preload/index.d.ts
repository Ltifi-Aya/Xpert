import { ElectronAPI } from '@electron-toolkit/preload'
import type { XpertApi } from './index'

declare global {
  interface Window {
    electron: ElectronAPI
    api: XpertApi
  }
}
