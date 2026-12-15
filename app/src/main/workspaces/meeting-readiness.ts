import { execFile } from 'child_process'
import { promisify } from 'util'
import { ipcMain, shell } from 'electron'
import type { MeetingReadiness, MeetingSetting } from '../../shared/meeting-readiness'

const execFileAsync = promisify(execFile)

const WINDOWS_READINESS_SCRIPT = `
$ErrorActionPreference = 'Stop'
$profiles = @(Get-NetConnectionProfile -ErrorAction SilentlyContinue)
$internet = @($profiles | Where-Object { $_.IPv4Connectivity -eq 'Internet' -or $_.IPv6Connectivity -eq 'Internet' }).Count -gt 0
$adapter = Get-CimInstance Win32_NetworkAdapter -ErrorAction SilentlyContinue |
  Where-Object { $_.NetEnabled -and $_.Speed -gt 0 } |
  Sort-Object Speed -Descending |
  Select-Object -First 1
$speedMbps = if ($null -ne $adapter) { [math]::Floor($adapter.Speed / 1000000) } else { $null }
$microphone = @(Get-PnpDevice -Class AudioEndpoint -PresentOnly -ErrorAction SilentlyContinue |
  Where-Object { $_.Status -eq 'OK' -and $_.InstanceId -match '0\\.0\\.1\\.' }).Count -gt 0
$camera = @(Get-PnpDevice -Class Camera -PresentOnly -ErrorAction SilentlyContinue |
  Where-Object { $_.Status -eq 'OK' }).Count -gt 0
$battery = Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1
$charging = $null
if ($null -ne $battery) {
  $power = Get-CimInstance -Namespace root\\wmi -ClassName BatteryStatus -ErrorAction SilentlyContinue |
    Select-Object -First 1
  if ($null -ne $power) { $charging = [bool]$power.PowerOnline }
}
$updatePending = Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired'
[pscustomobject]@{
  internetAvailable = [bool]$internet
  networkSpeedMbps = $speedMbps
  microphoneAvailable = [bool]$microphone
  cameraAvailable = [bool]$camera
  batteryPresent = ($null -ne $battery)
  batteryPercent = if ($null -ne $battery -and $null -ne $battery.EstimatedChargeRemaining) { [int]$battery.EstimatedChargeRemaining } else { $null }
  charging = $charging
  updateRestartPending = [bool]$updatePending
} | ConvertTo-Json -Compress
`

const WINDOWS_SETTINGS: Record<MeetingSetting, string> = {
  network: 'ms-settings:network-status',
  microphone: 'ms-settings:privacy-microphone',
  camera: 'ms-settings:privacy-webcam',
  update: 'ms-settings:windowsupdate',
  power: 'ms-settings:powersleep'
}

function isMeetingReadiness(value: unknown): value is MeetingReadiness {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const record = value as Record<string, unknown>
  return (
    typeof record.internetAvailable === 'boolean' &&
    (record.networkSpeedMbps === null ||
      (typeof record.networkSpeedMbps === 'number' && Number.isFinite(record.networkSpeedMbps))) &&
    typeof record.microphoneAvailable === 'boolean' &&
    typeof record.cameraAvailable === 'boolean' &&
    typeof record.batteryPresent === 'boolean' &&
    (record.batteryPercent === null ||
      (typeof record.batteryPercent === 'number' &&
        Number.isInteger(record.batteryPercent) &&
        record.batteryPercent >= 0 &&
        record.batteryPercent <= 100)) &&
    (record.charging === null || typeof record.charging === 'boolean') &&
    typeof record.updateRestartPending === 'boolean'
  )
}

async function checkWindowsReadiness(): Promise<MeetingReadiness> {
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', WINDOWS_READINESS_SCRIPT],
      { timeout: 12000, windowsHide: true, maxBuffer: 1024 * 1024 }
    )
    const parsed: unknown = JSON.parse(stdout)
    if (!isMeetingReadiness(parsed)) {
      throw new Error('Invalid readiness result.')
    }
    return parsed
  } catch (error) {
    console.error('Unable to check Windows meeting readiness', error)
    throw new Error(
      'Xpert n’a pas pu vérifier votre ordinateur. Réessayez ou consultez les réglages Windows.',
      { cause: error }
    )
  }
}

export function registerMeetingReadinessHandlers(): void {
  ipcMain.handle('meeting:readiness', async () => {
    if (process.platform !== 'win32') {
      throw new Error(
        'La vérification complète du matériel est disponible uniquement sous Windows.'
      )
    }
    return checkWindowsReadiness()
  })

  ipcMain.handle('meeting:open-setting', async (_event, setting: unknown) => {
    if (
      typeof setting !== 'string' ||
      !Object.prototype.hasOwnProperty.call(WINDOWS_SETTINGS, setting)
    ) {
      throw new Error('Ce réglage Windows n’est pas reconnu.')
    }
    try {
      await shell.openExternal(WINDOWS_SETTINGS[setting as MeetingSetting])
    } catch (error) {
      console.error('Unable to open Windows settings', error)
      throw new Error(
        'Xpert n’a pas pu ouvrir les réglages Windows. Ouvrez-les depuis le menu Démarrer.',
        { cause: error }
      )
    }
  })
}
