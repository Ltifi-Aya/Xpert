export type TextSize = 'normal' | 'large' | 'extra-large'

export interface UserPreferences {
  firstName: string
  textSize: TextSize
  onboardingComplete: boolean
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  firstName: '',
  textSize: 'normal',
  onboardingComplete: false
}

export function isUserPreferences(value: unknown): value is UserPreferences {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const record = value as Record<string, unknown>
  const hasControlCharacter =
    typeof record.firstName === 'string' &&
    Array.from(record.firstName).some((character) => {
      const code = character.charCodeAt(0)
      return code < 32 || code === 127
    })
  return (
    typeof record.firstName === 'string' &&
    record.firstName.length <= 60 &&
    !hasControlCharacter &&
    (record.textSize === 'normal' ||
      record.textSize === 'large' ||
      record.textSize === 'extra-large') &&
    typeof record.onboardingComplete === 'boolean'
  )
}
