import { execFileSync, spawn } from 'child_process'
import { existsSync } from 'fs'
import { basename, join } from 'path'
import { homedir } from 'os'
import { BrowserWindow, dialog, ipcMain } from 'electron'

const APPLICATIONS = {
  word: {
    name: 'Microsoft Word',
    windowsExecutables: ['WINWORD.EXE'],
    macApplication: 'Microsoft Word',
    linuxExecutables: ['/usr/bin/winword', '/usr/local/bin/winword']
  },
  excel: {
    name: 'Microsoft Excel',
    windowsExecutables: ['EXCEL.EXE'],
    macApplication: 'Microsoft Excel',
    linuxExecutables: ['/usr/bin/excel', '/usr/local/bin/excel']
  },
  powerpoint: {
    name: 'Microsoft PowerPoint',
    windowsExecutables: ['POWERPNT.EXE'],
    macApplication: 'Microsoft PowerPoint',
    linuxExecutables: ['/usr/bin/powerpoint', '/usr/local/bin/powerpoint']
  },
  teams: {
    name: 'Microsoft Teams',
    windowsExecutables: ['ms-teams.exe', 'Teams.exe'],
    macApplication: 'Microsoft Teams',
    linuxExecutables: ['/usr/bin/teams', '/usr/local/bin/teams']
  },
  outlook: {
    name: 'Microsoft Outlook',
    windowsExecutables: ['OUTLOOK.EXE'],
    macApplication: 'Microsoft Outlook',
    linuxExecutables: ['/usr/bin/outlook', '/usr/local/bin/outlook']
  }
} as const

type SoftwareId = keyof typeof APPLICATIONS
type SoftwareOpenResult = 'opened' | 'not-installed' | 'cancelled'

function assertSoftwareId(value: unknown): SoftwareId {
  if (typeof value !== 'string' || !Object.hasOwn(APPLICATIONS, value)) {
    throw new Error('Unsupported software identifier.')
  }
  return value as SoftwareId
}

function isExpectedMissingExecutable(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    (error.status === 1 || error.status === 2)
  )
}

function resolveWindowsExecutable(binaries: readonly string[]): string | null {
  const programDirectories = [process.env['ProgramFiles'], process.env['ProgramFiles(x86)']].filter(
    (path): path is string => path !== undefined
  )

  for (const binary of binaries) {
    const registryRoots = [
      `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${binary}`,
      `HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${binary}`,
      `HKLM\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${binary}`
    ]

    for (const root of registryRoots) {
      try {
        const output = execFileSync('reg.exe', ['query', root, '/ve'], {
          encoding: 'utf8',
          windowsHide: true
        })
        const registeredPath = output
          .match(/REG_SZ\s+(.+)/i)?.[1]
          ?.trim()
          .replace(/^"|"$/g, '')
        if (
          registeredPath &&
          basename(registeredPath).toLowerCase() === binary.toLowerCase() &&
          existsSync(registeredPath)
        ) {
          return registeredPath
        }
      } catch (error) {
        if (!isExpectedMissingExecutable(error)) {
          throw error
        }
      }
    }

    const fixedPaths = programDirectories.flatMap((directory) => [
      join(directory, 'Microsoft Office', 'root', 'Office16', binary),
      join(directory, 'Microsoft Office', 'Office16', binary)
    ])
    if (binary.toLowerCase() === 'ms-teams.exe') {
      fixedPaths.push(join(homedir(), 'AppData', 'Local', 'Microsoft', 'WindowsApps', binary))
    }
    const fixedPath = fixedPaths.find((path) => existsSync(path))
    if (fixedPath) {
      return fixedPath
    }
  }
  return null
}

function resolveMacApplication(application: string): string | null {
  const bundle = `${application}.app`
  const locations = [
    join('/Applications', bundle),
    join('/Applications/Microsoft Office', bundle),
    join(homedir(), 'Applications', bundle)
  ]
  return locations.find((path) => existsSync(path)) ?? null
}

function resolveLinuxExecutable(candidates: readonly string[]): string | null {
  return candidates.find((candidate) => existsSync(candidate)) ?? null
}

function findSoftwareExecutable(softwareId: SoftwareId): string | null {
  const application = APPLICATIONS[softwareId]
  if (process.platform === 'win32') {
    return resolveWindowsExecutable(application.windowsExecutables)
  }
  if (process.platform === 'darwin') {
    return resolveMacApplication(application.macApplication)
  }
  return resolveLinuxExecutable(application.linuxExecutables)
}

export function detectInstalledSoftwareIds(): SoftwareId[] {
  return (Object.keys(APPLICATIONS) as SoftwareId[]).filter(
    (softwareId) => findSoftwareExecutable(softwareId) !== null
  )
}

function launchFixedExecutable(executable: string, args: string[] = []): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
  })
}

async function openSoftware(
  event: Electron.IpcMainInvokeEvent,
  value: unknown
): Promise<SoftwareOpenResult> {
  const softwareId = assertSoftwareId(value)
  const application = APPLICATIONS[softwareId]
  const executable = findSoftwareExecutable(softwareId)
  if (!executable) {
    return 'not-installed'
  }

  const options = {
    type: 'warning' as const,
    title: `Ouvrir ${application.name} ?`,
    message: `${application.name} peut se connecter à Internet selon ses réglages.`,
    detail:
      'Le logiciel peut transmettre des données à son fournisseur. Xpert n’envoie pas vos fichiers. Continuez seulement si cela vous convient.',
    buttons: ['Ouvrir le logiciel', 'Annuler'],
    defaultId: 1,
    cancelId: 1,
    noLink: true
  }
  const parent = BrowserWindow.fromWebContents(event.sender)
  const confirmation = parent
    ? await dialog.showMessageBox(parent, options)
    : await dialog.showMessageBox(options)
  if (confirmation.response !== 0) {
    return 'cancelled'
  }

  if (process.platform === 'darwin') {
    await launchFixedExecutable('open', ['-a', application.macApplication])
  } else {
    await launchFixedExecutable(executable)
  }
  return 'opened'
}

export function registerSoftwareHandlers(): void {
  ipcMain.handle('software:open', (event, value: unknown) => openSoftware(event, value))
}
