import assert from 'node:assert/strict'
import test from 'node:test'
import { parseMeetingTime, resolveLocalTime } from '../../src/shared/timezones.ts'

test('resolves winter and summer client times using the correct daylight offset', () => {
  const winter = resolveLocalTime('2026-01-15', '15:00', 'America/Toronto')
  const summer = resolveLocalTime('2026-07-15', '15:00', 'America/Toronto')

  assert.equal(new Date(winter.instant).toISOString(), '2026-01-15T20:00:00.000Z')
  assert.equal(new Date(summer.instant).toISOString(), '2026-07-15T19:00:00.000Z')
})

test('identifies repeated and nonexistent wall-clock times at daylight transitions', () => {
  const repeated = resolveLocalTime('2026-11-01', '01:30', 'America/Toronto')

  assert.equal(repeated.ambiguous, true)
  assert.equal(new Date(repeated.instant).toISOString(), '2026-11-01T05:30:00.000Z')
  assert.throws(
    () => resolveLocalTime('2026-03-08', '02:30', 'America/Toronto'),
    /passage à l’heure d’été/
  )
})

test('parses explicit ISO, IANA, and calendar invitation times only', () => {
  assert.deepEqual(parseMeetingTime('Start: 2026-12-15T15:00:00-05:00'), {
    instant: Date.parse('2026-12-15T20:00:00Z'),
    timeZone: 'UTC'
  })
  assert.deepEqual(parseMeetingTime('2026-12-15 15:00 (America/Toronto)'), {
    instant: Date.parse('2026-12-15T20:00:00Z'),
    timeZone: 'America/Toronto'
  })
  assert.deepEqual(parseMeetingTime('DTSTART;TZID=Asia/Dubai:20261215T150000'), {
    instant: Date.parse('2026-12-15T11:00:00Z'),
    timeZone: 'Asia/Dubai'
  })
  assert.equal(parseMeetingTime('Réunion demain à 15 h'), null)
})
