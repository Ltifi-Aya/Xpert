import { spawn, execFile } from 'child_process'
import { constants } from 'fs'
import { copyFile, mkdtemp, open, rm } from 'fs/promises'
import { tmpdir } from 'os'
import { basename, extname, join } from 'path'
import { promisify } from 'util'
import { BrowserWindow, dialog, shell } from 'electron'
import { describe, markProduced, outputFolder } from './files'
import { formatSize } from '../../shared/format'
import type { WordConversionResult, WordGuidanceOutcome } from '../../shared/types'

const execFileAsync = promisify(execFile)
const WORD_TIMEOUT_MS = 60_000
const WORD_SHUTDOWN_GRACE_MS = 2_000
const ILOVEPDF_WORD_URL = 'https://www.ilovepdf.com/word_to_pdf'

function isErrorCode(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as NodeJS.ErrnoException).code === code
  )
}

/** Word's COM registration is present only when the desktop application is installed. */
export async function isWordInstalled(): Promise<boolean> {
  if (process.platform !== 'win32') {
    return false
  }

  try {
    await execFileAsync('reg.exe', ['query', 'HKCR\\Word.Application\\CLSID'], {
      windowsHide: true
    })
    return true
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error) {
      const code = (error as { code?: unknown }).code
      if (code === 1 || code === '1') {
        return false
      }
    }
    throw error
  }
}

function powershellCommand(sourcePath: string, targetPath: string): string {
  const source = Buffer.from(sourcePath, 'utf8').toString('base64')
  const target = Buffer.from(targetPath, 'utf8').toString('base64')
  const script = `
$ErrorActionPreference = 'Stop'
$source = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${source}'))
$target = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${target}'))
$existingWordPids = @(Get-Process -Name WINWORD -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
$word = $null
$document = $null
$ownsWord = $false
$failure = $null
try {
  $word = New-Object -ComObject Word.Application
  Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class XpertWordProcess { [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr handle, out uint processId); }'
  [uint32]$wordPid = 0
  [XpertWordProcess]::GetWindowThreadProcessId([IntPtr]$word.Hwnd, [ref]$wordPid) | Out-Null
  if ($wordPid -eq 0 -or $existingWordPids -contains [int]$wordPid) {
    throw 'Close any open Word windows before converting this document.'
  }
  $ownsWord = $true
  [Console]::Out.WriteLine('XPERT_WORD_PID=' + $wordPid)
  [Console]::Out.Flush()
  $word.Visible = $false
  $word.DisplayAlerts = 0
  $word.AutomationSecurity = 3
  $word.Options.UpdateLinksAtOpen = $false
  $document = $word.Documents.Open($source, $false, $true, $false)
  $document.ExportAsFixedFormat($target, 17)
} catch {
  $failure = $_.Exception.Message
} finally {
  if ($null -ne $document) {
    try { $document.Close(0) } catch { if ($null -eq $failure) { $failure = $_.Exception.Message } }
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($document)
  }
  if ($null -ne $word) {
    if ($ownsWord) {
      try { $word.Quit(0) } catch { if ($null -eq $failure) { $failure = $_.Exception.Message } }
    }
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($word)
  }
}
if ($null -ne $failure) {
  [Console]::Error.WriteLine($failure)
  exit 1
}
`

  return Buffer.from(script, 'utf16le').toString('base64')
}

function runTaskkill(pid: number, force: boolean): Promise<void> {
  const args = ['/PID', String(pid)]
  if (force) {
    args.unshift('/F')
  }
  return execFileAsync('taskkill.exe', args, {
    windowsHide: true,
    timeout: WORD_SHUTDOWN_GRACE_MS
  }).then(() => undefined)
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

async function stopWordProcess(pid: number): Promise<string | null> {
  let gracefulError: string | null = null
  try {
    await runTaskkill(pid, false)
  } catch (error) {
    gracefulError = error instanceof Error ? error.message : String(error)
  }

  await delay(WORD_SHUTDOWN_GRACE_MS)
  try {
    process.kill(pid, 0)
  } catch (error) {
    if (isErrorCode(error, 'ESRCH')) {
      return null
    }
  }

  try {
    await runTaskkill(pid, true)
    return null
  } catch (error) {
    const forcedError = error instanceof Error ? error.message : String(error)
    try {
      process.kill(pid, 0)
    } catch (processError) {
      if (isErrorCode(processError, 'ESRCH')) {
        return null
      }
    }
    return [gracefulError, forcedError].filter(Boolean).join('; ')
  }
}

function runWordAutomation(sourcePath: string, targetPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'powershell.exe',
      [
        '-NoLogo',
        '-NoProfile',
        '-NonInteractive',
        '-STA',
        '-EncodedCommand',
        powershellCommand(sourcePath, targetPath)
      ],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }
    )
    let stdout = ''
    let stderr = ''
    let wordPid: number | null = null
    let settled = false
    let timingOut = false

    const timeout = setTimeout(
      () => {
        timingOut = true
        void (async () => {
          let shutdownError: string | null = null
          if (wordPid !== null) {
            shutdownError = await stopWordProcess(wordPid)
          }
          if (!settled) {
            child.kill()
            settled = true
            const suffix =
              wordPid === null
                ? ' Word may still be running; check it before retrying.'
                : shutdownError
                  ? ' Word could not be stopped cleanly: ' + shutdownError
                  : ''
            reject(new Error('Word did not finish within 60 seconds.' + suffix))
          }
        })()
      },
      WORD_TIMEOUT_MS - WORD_SHUTDOWN_GRACE_MS * 3 - 1_000
    )

    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString()
      const match = stdout.match(/XPERT_WORD_PID=(\d+)/)
      if (match) {
        wordPid = Number(match[1])
      }
    })
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    child.on('error', (error) => {
      clearTimeout(timeout)
      if (!settled) {
        settled = true
        reject(error)
      }
    })
    child.on('close', (code) => {
      clearTimeout(timeout)
      if (settled || timingOut) {
        return
      }
      settled = true
      if (code === 0) {
        resolve()
      } else {
        const detail = stderr.trim()
        reject(
          new Error(
            detail
              ? 'Word could not convert this document: ' + detail
              : 'Word could not convert this document. It may be protected or require an interactive prompt.'
          )
        )
      }
    })
  })
}

function isAlreadyExistsError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as NodeJS.ErrnoException).code === 'EEXIST'
  )
}

async function copyToAvailableName(
  temporaryPath: string,
  folder: string,
  sourcePath: string
): Promise<string> {
  const stem = basename(sourcePath, extname(sourcePath))
  for (let attempt = 1; ; attempt++) {
    const suffix = attempt === 1 ? '' : ` (${attempt})`
    const targetPath = join(folder, `${stem}${suffix}.pdf`)
    try {
      await copyFile(temporaryPath, targetPath, constants.COPYFILE_EXCL)
      return targetPath
    } catch (error) {
      if (!isAlreadyExistsError(error)) {
        throw error
      }
    }
  }
}

async function assertPdfFile(filePath: string): Promise<void> {
  const handle = await open(filePath, 'r')
  try {
    const signature = Buffer.alloc(5)
    const { bytesRead } = await handle.read(signature, 0, signature.length, 0)
    if (bytesRead !== signature.length || signature.toString('ascii') !== '%PDF-') {
      throw new Error('Word did not produce a valid PDF file.')
    }
  } finally {
    await handle.close()
  }
}

export async function convertWordDocument(filePath: string): Promise<WordConversionResult> {
  if (process.platform !== 'win32') {
    throw new Error('Word conversion is currently available on Windows only.')
  }
  if (!(await isWordInstalled())) {
    throw new Error('Microsoft Word is not installed.')
  }

  const extension = extname(filePath).toLowerCase()
  if (extension !== '.doc' && extension !== '.docx') {
    throw new Error('Choose a .doc or .docx file to convert.')
  }

  const source = await describe(filePath)
  const folder = await outputFolder()
  const temporaryDirectory = await mkdtemp(join(tmpdir(), 'xpert-word-to-pdf-'))
  const temporaryPdf = join(temporaryDirectory, 'converted.pdf')
  try {
    await runWordAutomation(filePath, temporaryPdf)
    await assertPdfFile(temporaryPdf)
    const outputPath = await copyToAvailableName(temporaryPdf, folder, filePath)
    markProduced(outputPath)
    const result = await describe(outputPath)
    return { source, result }
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true })
  }
}

export async function guideWordConversion(filePath: string): Promise<WordGuidanceOutcome> {
  const source = await describe(filePath)
  const parent = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]

  const detail = [
    'Document: ' + source.name,
    'Current size: ' + formatSize(source.size),
    '',
    'Xpert will not send this document anywhere. It will only open the iLovePDF',
    'Word-to-PDF page in your browser, and you choose there whether to upload it.',
    '',
    'iLovePDF is an online service. Your document would leave your computer and',
    'be processed on their servers. Do not do this if it is confidential or',
    'belongs to a client.'
  ].join('\n')

  const { response } = await dialog.showMessageBox(parent, {
    type: 'warning',
    title: 'This document would leave your computer',
    message: 'Open the iLovePDF website?',
    detail,
    buttons: ['Cancel', 'Open the website'],
    defaultId: 0,
    cancelId: 0,
    noLink: true
  })

  if (response !== 1) {
    return { kind: 'cancelled' }
  }

  await shell.openExternal(ILOVEPDF_WORD_URL)
  return { kind: 'guided', source }
}
