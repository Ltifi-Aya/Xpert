import assert from 'node:assert/strict'
import test from 'node:test'
import { assessLink } from '../../src/renderer/src/workspaces/security.ts'
import { estimatePasswordStrength } from '../../src/renderer/src/workspaces/password-strength.ts'

test('does not make a network request while checking a link', () => {
  const originalFetch = globalThis.fetch
  let fetchCalled = false
  globalThis.fetch = () => {
    fetchCalled = true
    throw new Error('Network access is not allowed in this test.')
  }

  try {
    assert.equal(assessLink('https://example.org').verdict, 'safe')
    assert.equal(fetchCalled, false)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('reports HTTP, IP addresses, lookalike domains, deceptive characters and shorteners', () => {
  const insecure = assessLink('http://example.org/sign-in')
  const ipAddress = assessLink('http://192.168.1.10/login')
  const lookalike = assessLink('https://micros0ft-account.example/login')
  const deceptive = assessLink('https://gοogle.example/login')
  const shortener = assessLink('https://bit.ly/example')

  assert.equal(insecure.verdict, 'caution')
  assert.equal(ipAddress.verdict, 'dangerous')
  assert.equal(lookalike.verdict, 'dangerous')
  assert.equal(deceptive.verdict, 'dangerous')
  assert.equal(shortener.verdict, 'caution')
  assert.ok(insecure.reasons.some((reason) => reason.includes('HTTPS')))
})

test('returns only score and feedback from the local password estimator', () => {
  const weak = estimatePasswordStrength('password')
  const stronger = estimatePasswordStrength('correct horse battery staple 481!')

  assert.ok(stronger.score > weak.score)
  assert.equal(Object.hasOwn(weak, 'password'), false)
  assert.equal(Array.isArray(weak.suggestions), true)
})
