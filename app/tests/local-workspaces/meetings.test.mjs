import assert from 'node:assert/strict'
import test from 'node:test'
import { isKnownMeetingUrl, parseMeetingInvitation } from '../../src/shared/meetings.ts'

test('finds a supported meeting URL in pasted invitation text', () => {
  const invitation = parseMeetingInvitation(
    'Votre réunion commence à 14 h : https://teams.microsoft.com/l/meetup-join/123.'
  )

  assert.equal(invitation.service, 'Teams')
  assert.equal(invitation.secure, true)
  assert.match(invitation.url, /^https:\/\/teams\.microsoft\.com\//)
})

test('finds a supported bare meeting address after an unrelated URL', () => {
  const invitation = parseMeetingInvitation(
    'Informations : https://example.org/details — Rejoindre : zoom.us/j/123'
  )

  assert.equal(invitation.service, 'Zoom')
  assert.equal(invitation.secure, true)
})

test('does not recognize a lookalike or allow an insecure meeting URL to open', () => {
  const lookalike = parseMeetingInvitation('https://teams-microsoft.example/meeting')
  const insecure = parseMeetingInvitation('http://meet.google.com/abc')

  assert.equal(lookalike.service, null)
  assert.equal(insecure.service, 'Google Meet')
  assert.equal(insecure.secure, false)
  assert.equal(isKnownMeetingUrl(insecure.url), false)
})

test('rejects credentials and unrecognized hosts at the main-process boundary', () => {
  assert.equal(isKnownMeetingUrl('https://person@teams.microsoft.com/meeting'), false)
  assert.equal(isKnownMeetingUrl('https://teams.microsoft.com.example.org/meeting'), false)
  assert.equal(isKnownMeetingUrl('https://meet.google.com/abc'), true)
})
