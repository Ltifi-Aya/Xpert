export const MEETING_SERVICES = [
  { host: 'teams.microsoft.com', name: 'Teams' },
  { host: 'teams.live.com', name: 'Teams' },
  { host: 'zoom.us', name: 'Zoom' },
  { host: 'meet.google.com', name: 'Google Meet' },
  { host: 'webex.com', name: 'Webex' }
] as const

export type MeetingService = (typeof MEETING_SERVICES)[number]['name']

export interface MeetingInvitation {
  url: string | null
  service: MeetingService | null
  secure: boolean
}

function providerFor(hostname: string): MeetingService | null {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  return (
    MEETING_SERVICES.find(({ host: known }) => host === known || host.endsWith(`.${known}`))
      ?.name ?? null
  )
}

export function getMeetingProvider(value: string): string {
  const hostname = new URL(value).hostname
  const provider = providerFor(hostname)
  if (!provider) {
    throw new Error('Unsupported meeting provider.')
  }
  return provider === 'Teams' ? 'Microsoft Teams' : provider
}

export function isKnownMeetingUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 4096) {
    return false
  }

  try {
    const url = new URL(value)
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      providerFor(url.hostname) !== null
    )
  } catch {
    return false
  }
}

export function parseMeetingInvitation(value: string): MeetingInvitation {
  const text = value.slice(0, 50000)
  const urls: string[] = text.match(/(?:https?:\/\/|www\.)[^\s<>"']+/gi) ?? []
  const knownHosts = MEETING_SERVICES.map(({ host }) => host.replaceAll('.', '\\.')).join('|')
  const bareUrlPattern = new RegExp(
    `(?:^|\\s)((?:[a-z0-9-]+\\.)*(?:${knownHosts})(?:\\/[^\\s<>"']*)?)`,
    'gi'
  )
  for (const match of text.matchAll(bareUrlPattern)) {
    if (match[1]) {
      urls.push(match[1])
    }
  }

  let firstUnknown: MeetingInvitation | null = null
  for (const candidate of urls) {
    const cleaned = candidate.replace(/[.,!?;:)]+$/, '')
    const normalized =
      cleaned.startsWith('https://') || cleaned.startsWith('http://')
        ? cleaned
        : `https://${cleaned}`
    try {
      const url = new URL(normalized)
      const service = providerFor(url.hostname)
      if (service && !url.username && !url.password) {
        return { url: url.toString(), service, secure: url.protocol === 'https:' }
      }
      if (!firstUnknown && ['https:', 'http:'].includes(url.protocol) && url.hostname) {
        firstUnknown = { url: url.toString(), service: null, secure: false }
      }
    } catch {
      continue
    }
  }

  return firstUnknown ?? { url: null, service: null, secure: false }
}
