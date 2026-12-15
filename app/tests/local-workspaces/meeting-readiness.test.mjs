import assert from 'node:assert/strict'
import test from 'node:test'
import { getNetworkQuality } from '../../src/shared/meeting-readiness.ts'

test('classifies estimated network quality from local link speed', () => {
  assert.equal(getNetworkQuality(true, 1000), 'good')
  assert.equal(getNetworkQuality(true, 25), 'fair')
  assert.equal(getNetworkQuality(true, 5), 'poor')
  assert.equal(getNetworkQuality(false, 1000), 'offline')
  assert.equal(getNetworkQuality(true, null), 'unknown')
})
