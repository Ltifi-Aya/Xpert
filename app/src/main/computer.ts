import { execFile } from 'child_process'
import { promisify } from 'util'
import { BrowserWindow, clipboard, dialog, ipcMain, shell } from 'electron'
import { ACCENTED_CHARACTERS, FRENCH_LAYOUT_TIP, USEFUL_SHORTCUTS } from '../shared/types'
import type {
  AddFrenchKeyboardResult,
  ComputerDiskUsage,
  ComputerErrorCode,
  ComputerKeyboardLayout,
  ComputerResult
} from '../shared/types'
import { COMPUTER_COPY } from '../renderer/src/copy/computer'

const execFileAsync = promisify(execFile)
const POWERSHELL_TIMEOUT_MS = 10_000
const GET_KEYBOARD_LAYOUTS = `
$ErrorActionPreference = 'Stop'
$layouts = @(
  foreach ($language in (Get-WinUserLanguageList)) {
    foreach ($tip in $language.InputMethodTips) {
      [PSCustomObject]@{
        languageTag = [string]$language.LanguageTag
        inputMethodTip = [string]$tip
      }
    }
  }
)
ConvertTo-Json -InputObject $layouts -Compress
`

const ADD_FRENCH_KEYBOARD = `
$ErrorActionPreference = 'Stop'
$languages = Get-WinUserLanguageList
$french = $languages | Where-Object { $_.LanguageTag -eq 'fr-FR' } | Select-Object -First 1
if ($null -eq $french) {
  $french = (New-WinUserLanguageList -Language 'fr-FR')[0]
  $languages.Add($french)
}
if (-not $french.InputMethodTips.Contains('${FRENCH_LAYOUT_TIP}')) {
  $french.InputMethodTips.Add('${FRENCH_LAYOUT_TIP}')
}
Set-WinUserLanguageList -LanguageList $languages -Force | Out-Null
`

const GET_DISK_USAGE = `
$ErrorActionPreference = 'Stop'
$drives = @(
  Get-CimInstance -ClassName Win32_LogicalDisk -Filter 'DriveType = 3' |
    Select-Object @{
      Name = 'drive'
      Expression = { [string]$_.DeviceID }
    }, @{
      Name = 'sizeBytes'
      Expression = { [double]$_.Size }
    }, @{
      Name = 'freeBytes'
      Expression = { [double]$_.FreeSpace }
    }
)
ConvertTo-Json -InputObject $drives -Compress
`

class ComputerOperationError extends Error {
  constructor(readonly code: ComputerErrorCode) {
    super(code)
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function parseJson(output: string): unknown {
  try {
    return JSON.parse(output) as unknown
  } catch (error) {
    console.error('Could not parse Windows system information.', error)
    throw new ComputerOperationError('invalid-data')
  }
}

export function parseKeyboardLayouts(output: string): ComputerKeyboardLayout[] {
  const parsed = parseJson(output)
  const values = Array.isArray(parsed) ? parsed : [parsed]

  return values.map((value) => {
    if (
      !isRecord(value) ||
      typeof value.languageTag !== 'string' ||
      !/^[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/u.test(value.languageTag) ||
      typeof value.inputMethodTip !== 'string' ||
      !/^[\da-f]{4}:[\da-f]{8}$/iu.test(value.inputMethodTip)
    ) {
      throw new ComputerOperationError('invalid-data')
    }

    return {
      languageTag: value.languageTag,
      inputMethodTip: value.inputMethodTip.toLowerCase()
    }
  })
}

export function parseDiskUsage(output: string): ComputerDiskUsage[] {
  const parsed = parseJson(output)
  const values = Array.isArray(parsed) ? parsed : [parsed]

  return values.map((value) => {
    if (
      !isRecord(value) ||
      typeof value.drive !== 'string' ||
      !/^[a-z]:$/iu.test(value.drive) ||
      typeof value.sizeBytes !== 'number' ||
      !Number.isFinite(value.sizeBytes) ||
      value.sizeBytes <= 0 ||
      typeof value.freeBytes !== 'number' ||
      !Number.isFinite(value.freeBytes) ||
      value.freeBytes < 0 ||
      value.freeBytes > value.sizeBytes
    ) {
      throw new ComputerOperationError('invalid-data')
    }

    return {
      drive: value.drive.toUpperCase(),
      sizeBytes: value.sizeBytes,
      freeBytes: value.freeBytes
    }
  })
}

async function runPowerShell(script: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script],
      {
        windowsHide: true,
        timeout: POWERSHELL_TIMEOUT_MS,
        maxBuffer: 256 * 1024
      }
    )
    return stdout.trim()
  } catch (error) {
    if (isRecord(error) && error.code === 'ETIMEDOUT') {
      console.error('Windows system query timed out.', error)
      throw new ComputerOperationError('timeout')
    }
    console.error('Windows system query failed.', error)
    throw new ComputerOperationError('system')
  }
}

async function toComputerResult<T>(operation: () => Promise<T>): Promise<ComputerResult<T>> {
  try {
    return { ok: true, value: await operation() }
  } catch (error) {
    if (error instanceof ComputerOperationError) {
      return { ok: false, error: error.code }
    }
    console.error('Unexpected computer operation failure.', error)
    return { ok: false, error: 'system' }
  }
}

function unsupported<T>(): ComputerResult<T> {
  return { ok: false, error: 'unsupported' }
}

export async function getKeyboardLayouts(): Promise<ComputerResult<ComputerKeyboardLayout[]>> {
  if (process.platform !== 'win32') {
    return unsupported()
  }

  return toComputerResult(async () =>
    parseKeyboardLayouts(await runPowerShell(GET_KEYBOARD_LAYOUTS))
  )
}

async function addFrenchKeyboard(): Promise<AddFrenchKeyboardResult> {
  if (process.platform !== 'win32') {
    return unsupported()
  }

  return toComputerResult(async () => {
    const layouts = await getKeyboardLayouts()
    if (!layouts.ok) {
      throw new ComputerOperationError(layouts.error)
    }
    if (layouts.value.some((layout) => layout.inputMethodTip === FRENCH_LAYOUT_TIP)) {
      return 'already-available'
    }

    const parent = BrowserWindow.getFocusedWindow()
    const options = {
      type: 'warning',
      title: COMPUTER_COPY.nativeConfirmation.title,
      message: COMPUTER_COPY.nativeConfirmation.message,
      detail: COMPUTER_COPY.nativeConfirmation.detail,
      buttons: [...COMPUTER_COPY.nativeConfirmation.buttons],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    } satisfies Electron.MessageBoxOptions
    const { response } = parent
      ? await dialog.showMessageBox(parent, options)
      : await dialog.showMessageBox(options)

    if (response !== 1) {
      return 'cancelled'
    }

    await runPowerShell(ADD_FRENCH_KEYBOARD)
    return 'added'
  })
}

export async function getDiskUsage(): Promise<ComputerResult<ComputerDiskUsage[]>> {
  if (process.platform !== 'win32') {
    return unsupported()
  }

  return toComputerResult(async () => parseDiskUsage(await runPowerShell(GET_DISK_USAGE)))
}

async function openStorageSettings(): Promise<ComputerResult<true>> {
  if (process.platform !== 'win32') {
    return unsupported()
  }

  return toComputerResult<true>(async () => {
    await shell.openExternal('ms-settings:storagesense')
    return true
  })
}

async function copyAccentCharacter(id: unknown): Promise<ComputerResult<true>> {
  if (process.platform !== 'win32') {
    return unsupported()
  }
  const character = ACCENTED_CHARACTERS.find((item) => item.id === id)
  if (!character) {
    return { ok: false, error: 'invalid-request' }
  }

  return toComputerResult<true>(async () => {
    clipboard.writeText(character.character)
    return true
  })
}

async function copyShortcut(id: unknown): Promise<ComputerResult<true>> {
  if (process.platform !== 'win32') {
    return unsupported()
  }
  const shortcut = USEFUL_SHORTCUTS.find((item) => item.id === id)
  if (!shortcut) {
    return { ok: false, error: 'invalid-request' }
  }

  return toComputerResult<true>(async () => {
    clipboard.writeText(shortcut.keys)
    return true
  })
}

export function registerComputerHandlers(): void {
  ipcMain.handle('computer:keyboards', () => getKeyboardLayouts())
  ipcMain.handle('computer:add-french-keyboard', () => addFrenchKeyboard())
  ipcMain.handle('computer:disk-usage', () => getDiskUsage())
  ipcMain.handle('computer:open-storage-settings', () => openStorageSettings())
  ipcMain.handle('computer:copy-accent', (_event, id: unknown) => copyAccentCharacter(id))
  ipcMain.handle('computer:copy-shortcut', (_event, id: unknown) => copyShortcut(id))
}
