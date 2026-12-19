export interface MeetingReadiness {
  internetAvailable: boolean
  networkSpeedMbps: number | null
  microphoneAvailable: boolean
  cameraAvailable: boolean
  batteryPresent: boolean
  batteryPercent: number | null
  charging: boolean | null
  updateRestartPending: boolean
}

export type MeetingSetting = 'network' | 'microphone' | 'camera' | 'update' | 'power'

export function getNetworkQuality(
  internetAvailable: boolean,
  speedMbps: number | null
): 'good' | 'fair' | 'poor' | 'offline' | 'unknown' {
  if (!internetAvailable) {
    return 'offline'
  }
  if (speedMbps === null || !Number.isFinite(speedMbps) || speedMbps <= 0) {
    return 'unknown'
  }
  if (speedMbps >= 100) {
    return 'good'
  }
  return speedMbps >= 10 ? 'fair' : 'poor'
}
