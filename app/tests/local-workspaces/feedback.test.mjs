import assert from 'node:assert/strict'
import test from 'node:test'
import { isFeedbackInput, isFeedbackRecord, isFeedbackRecords } from '../../src/shared/feedback.ts'

const validFeedback = {
  rating: 'positive',
  comment: 'Les étapes étaient claires.',
  screen: 'documents'
}

test('feedback allows only a rating, optional comment, and a known screen', () => {
  assert.equal(isFeedbackInput(validFeedback), true)
  assert.equal(isFeedbackInput({ ...validFeedback, comment: '' }), true)
  assert.equal(isFeedbackInput({ ...validFeedback, screen: 'secret-file-name.pdf' }), false)
  assert.equal(isFeedbackInput({ ...validFeedback, extra: 'unexpected data' }), false)
  assert.equal(isFeedbackInput({ ...validFeedback, comment: 'x'.repeat(2001) }), false)
})

test('stored feedback contains only the anonymous fields and valid metadata', () => {
  const record = {
    ...validFeedback,
    appVersion: '0.1.0',
    createdAt: '2026-12-19T12:00:00.000Z'
  }
  assert.equal(isFeedbackRecord(record), true)
  assert.equal(isFeedbackRecord({ ...record, name: 'Mohamed' }), false)
  assert.equal(isFeedbackRecord({ ...record, createdAt: 'not-a-date' }), false)
  assert.equal(isFeedbackRecords([record]), true)
  assert.equal(isFeedbackRecords([record, { ...record, fileName: 'client.docx' }]), false)
})
