export interface ClientCity {
  name: string
  timeZone: string
}

export interface SavedMeetingReminder {
  id: string
  startsAt: number
  url: string
}

export interface MissionToolsData {
  clients: ClientCity[]
  reminders: SavedMeetingReminder[]
}

export interface LocalTimeResolution {
  instant: number
  ambiguous: boolean
}

export interface ParsedMeetingTime {
  instant: number
  timeZone: string
}

export const COMMON_CLIENT_CITIES: ClientCity[] = [
  { name: 'Montréal', timeZone: 'America/Toronto' },
  { name: 'New York', timeZone: 'America/New_York' },
  { name: 'Londres', timeZone: 'Europe/London' },
  { name: 'Paris', timeZone: 'Europe/Paris' },
  { name: 'Dubaï', timeZone: 'Asia/Dubai' },
  { name: 'Singapour', timeZone: 'Asia/Singapore' },
  { name: 'Tokyo', timeZone: 'Asia/Tokyo' },
  { name: 'Sydney', timeZone: 'Australia/Sydney' }
]

function assertTimeZone(timeZone: string): void {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
  } catch (error) {
    throw new Error('Ce fuseau horaire n’est pas reconnu.', { cause: error })
  }
}

function zonedParts(date: Date, timeZone: string): number[] {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date)
  const values = new Map(parts.map(({ type, value }) => [type, Number(value)]))
  return [
    values.get('year') ?? 0,
    values.get('month') ?? 0,
    values.get('day') ?? 0,
    values.get('hour') ?? 0,
    values.get('minute') ?? 0,
    values.get('second') ?? 0
  ]
}

function sameMinute(parts: number[], expected: number[]): boolean {
  return parts.slice(0, 5).every((part, index) => part === expected[index])
}

export function resolveLocalTime(
  dateValue: string,
  timeValue: string,
  timeZone: string
): LocalTimeResolution {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateValue)
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(timeValue)
  if (!dateMatch || !timeMatch) {
    throw new Error('Saisissez une date et une heure valides.')
  }
  assertTimeZone(timeZone)

  const expected = [
    Number(dateMatch[1]),
    Number(dateMatch[2]),
    Number(dateMatch[3]),
    Number(timeMatch[1]),
    Number(timeMatch[2]),
    0
  ]
  const [year, month, day, hour, minute] = expected
  const baseUtc = Date.UTC(year, month - 1, day, hour, minute)
  const validDate = new Date(baseUtc)
  if (
    validDate.getUTCFullYear() !== year ||
    validDate.getUTCMonth() + 1 !== month ||
    validDate.getUTCDate() !== day ||
    hour > 23 ||
    minute > 59
  ) {
    throw new Error('Saisissez une date et une heure valides.')
  }

  const sampleInstants = [-36, -12, 0, 12, 36].map((hours) => baseUtc + hours * 60 * 60 * 1000)
  const offsets = new Set(
    sampleInstants.map((instant) => {
      const local = zonedParts(new Date(instant), timeZone)
      const localAsUtc = Date.UTC(local[0], local[1] - 1, local[2], local[3], local[4], local[5])
      return localAsUtc - instant
    })
  )

  const matches = [...offsets]
    .map((offset) => baseUtc - offset)
    .filter((instant) => sameMinute(zonedParts(new Date(instant), timeZone), expected))
    .sort((left, right) => left - right)

  if (matches.length === 0) {
    throw new Error(
      'Cette heure locale n’existe pas à cause du passage à l’heure d’été. Choisissez une autre heure.'
    )
  }
  return { instant: matches[0], ambiguous: matches.length > 1 }
}

export function getLocalTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

export function formatTimeInZone(instant: number, timeZone: string): string {
  assertTimeZone(timeZone)
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone
  }).format(new Date(instant))
}

function parseIcsMeetingTime(text: string): ParsedMeetingTime | null {
  const match =
    /DTSTART(?:;TZID=([^:;\r\n]+))?:(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?/i.exec(text)
  if (!match) {
    return null
  }
  const [, zone, year, month, day, hour, minute, seconds = '00', utc] = match
  const dateValue = `${year}-${month}-${day}`
  const timeValue = `${hour}:${minute}`
  if (utc) {
    const instant = Date.UTC(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(seconds)
    )
    return Number.isFinite(instant) ? { instant, timeZone: 'UTC' } : null
  }
  if (!zone) {
    return null
  }
  try {
    const resolved = resolveLocalTime(dateValue, timeValue, zone)
    return { instant: resolved.instant, timeZone: zone }
  } catch {
    return null
  }
}

export function parseMeetingTime(text: string): ParsedMeetingTime | null {
  const boundedText = text.slice(0, 50000)
  const icsTime = parseIcsMeetingTime(boundedText)
  if (icsTime) {
    return icsTime
  }

  const offsetMatch = /\b(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2}))\b/i.exec(
    boundedText
  )
  if (offsetMatch) {
    const instant = Date.parse(offsetMatch[1])
    return Number.isFinite(instant) ? { instant, timeZone: 'UTC' } : null
  }

  const localMatch =
    /\b(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::\d{2})?\s*(?:\(([^)]+)\)|([A-Za-z_]+\/[A-Za-z0-9_+.-]+(?:\/[A-Za-z0-9_+.-]+)*))/i.exec(
      boundedText
    )
  if (!localMatch) {
    return null
  }
  const timeZone = (localMatch[3] ?? localMatch[4]).trim()
  try {
    const resolved = resolveLocalTime(localMatch[1], localMatch[2], timeZone)
    return { instant: resolved.instant, timeZone }
  } catch {
    return null
  }
}
