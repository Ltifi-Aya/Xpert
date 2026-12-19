import assert from 'node:assert/strict'
import test from 'node:test'
import { DEFAULT_USER_PREFERENCES, isUserPreferences } from '../../src/shared/preferences.ts'

test('default preferences start onboarding with a normal text size', () => {
  assert.deepEqual(DEFAULT_USER_PREFERENCES, {
    firstName: '',
    textSize: 'normal',
    onboardingComplete: false
  })
  assert.equal(isUserPreferences(DEFAULT_USER_PREFERENCES), true)
})

test('preferences reject invalid sizes, names, and completion values', () => {
  assert.equal(isUserPreferences({ ...DEFAULT_USER_PREFERENCES, textSize: 'huge' }), false)
  assert.equal(isUserPreferences({ ...DEFAULT_USER_PREFERENCES, firstName: 'A'.repeat(61) }), false)
  assert.equal(isUserPreferences({ ...DEFAULT_USER_PREFERENCES, firstName: 'A\nB' }), false)
  assert.equal(isUserPreferences({ ...DEFAULT_USER_PREFERENCES, onboardingComplete: 1 }), false)
  assert.equal(isUserPreferences({ ...DEFAULT_USER_PREFERENCES, name: 'not collected' }), false)
})
