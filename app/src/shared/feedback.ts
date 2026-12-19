export const FEEDBACK_SCREENS = [
  'home',
  'documents',
  'meetings',
  'timezones',
  'computer',
  'guides',
  'assistant',
  'security',
  'settings',
  'help',
  'onboarding'
] as const

export type FeedbackScreen = (typeof FEEDBACK_SCREENS)[number]
export type FeedbackRating = 'positive' | 'neutral' | 'negative'

export interface FeedbackInput {
  rating: FeedbackRating
  comment: string
  screen: FeedbackScreen
}

export interface FeedbackRecord extends FeedbackInput {
  appVersion: string
  createdAt: string
}

export function isFeedbackInput(value: unknown): value is FeedbackInput {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const record = value as Record<string, unknown>
  const keys = Object.keys(record).sort()
  return (
    keys.length === 3 &&
    keys[0] === 'comment' &&
    keys[1] === 'rating' &&
    keys[2] === 'screen' &&
    (record.rating === 'positive' || record.rating === 'neutral' || record.rating === 'negative') &&
    typeof record.comment === 'string' &&
    record.comment.length <= 2000 &&
    FEEDBACK_SCREENS.includes(record.screen as FeedbackScreen)
  )
}

export function isFeedbackRecord(value: unknown): value is FeedbackRecord {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const record = value as Record<string, unknown>
  const keys = Object.keys(record).sort()
  return (
    keys.length === 5 &&
    keys[0] === 'appVersion' &&
    keys[1] === 'comment' &&
    keys[2] === 'createdAt' &&
    keys[3] === 'rating' &&
    keys[4] === 'screen' &&
    isFeedbackInput({
      rating: record.rating,
      comment: record.comment,
      screen: record.screen
    }) &&
    typeof record.appVersion === 'string' &&
    record.appVersion.length > 0 &&
    record.appVersion.length <= 80 &&
    typeof record.createdAt === 'string' &&
    Number.isFinite(Date.parse(record.createdAt))
  )
}

export function isFeedbackRecords(value: unknown): value is FeedbackRecord[] {
  return Array.isArray(value) && value.every(isFeedbackRecord)
}
