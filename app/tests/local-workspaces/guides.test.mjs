import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const guidesDirectory = fileURLToPath(
  new URL('../../src/renderer/src/data/guides/', import.meta.url)
)

test('stores five step-by-step tasks for each supported software as local data', () => {
  const files = readdirSync(guidesDirectory)
    .filter((file) => file.endsWith('.json'))
    .sort()

  assert.deepEqual(files, [
    'excel.json',
    'outlook.json',
    'powerpoint.json',
    'teams.json',
    'word.json'
  ])

  for (const file of files) {
    const guide = JSON.parse(readFileSync(join(guidesDirectory, file), 'utf8'))
    assert.equal(guide.tasks.length, 5, `${file} should contain five tasks`)
    assert.ok(guide.tasks.every((task) => task.title && task.steps.length >= 2))
  }
})
