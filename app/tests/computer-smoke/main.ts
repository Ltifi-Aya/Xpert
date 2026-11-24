import { app } from 'electron'
import {
  getDiskUsage,
  getKeyboardLayouts,
  parseDiskUsage,
  parseKeyboardLayouts
} from '../../src/main/computer'
import { formatDiskSpace } from '../../src/shared/format'

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) {
    throw new Error(message)
  }
}

function assertInvalidData(operation: () => unknown, message: string): void {
  try {
    operation()
  } catch (error) {
    assert(error instanceof Error && error.message === 'invalid-data', message)
    return
  }
  throw new Error(message)
}

async function runSmokeTest(): Promise<void> {
  const keyboards = parseKeyboardLayouts(
    '[{"languageTag":"fr-FR","inputMethodTip":"040C:0000040C"},{"languageTag":"en-US","inputMethodTip":"0409:00000409"}]'
  )
  assert(keyboards.length === 2, 'Every configured keyboard must be retained.')
  assert(
    keyboards[0].inputMethodTip === '040c:0000040c',
    'Keyboard identifiers must be normalized for matching.'
  )
  assert(parseKeyboardLayouts('[]').length === 0, 'An empty language list must be accepted.')
  assertInvalidData(
    () => parseKeyboardLayouts('[{"languageTag":"fr-FR","inputMethodTip":"invalid"}]'),
    'Malformed keyboard identifiers must be rejected.'
  )

  const drives = parseDiskUsage(
    '[{"drive":"c:","sizeBytes":1000,"freeBytes":250},{"drive":"d:","sizeBytes":2000,"freeBytes":0}]'
  )
  assert(drives.length === 2, 'Every local drive must be retained.')
  assert(
    drives[0].drive === 'C:' && drives[0].sizeBytes === 1000 && drives[0].freeBytes === 250,
    'Drive letters and capacity values must be parsed accurately.'
  )
  assert(drives[1].freeBytes === 0, 'A full drive must be accepted as valid data.')
  assert(formatDiskSpace(1024 ** 3) === '1.0 Go', 'Disk sizes must use readable French units.')
  assertInvalidData(
    () => parseDiskUsage('[{"drive":"c:","sizeBytes":1000,"freeBytes":1200}]'),
    'A drive cannot have more free space than total capacity.'
  )

  if (process.platform !== 'win32') {
    console.log('Validated Windows data parsing; native reads are Windows-only.')
    return
  }

  const actualKeyboards = await getKeyboardLayouts()
  assert(
    actualKeyboards.ok,
    `The current user's keyboard layouts must be readable (${actualKeyboards.ok ? '' : actualKeyboards.error}).`
  )
  const actualDisks = await getDiskUsage()
  assert(
    actualDisks.ok,
    `Local disk capacity must be readable without administrator rights (${actualDisks.ok ? '' : actualDisks.error}).`
  )
  assert(actualDisks.value.length > 0, 'At least one local fixed drive must be reported.')
  console.log('Validated Windows keyboard and disk reads through the main process.')
}

app.whenReady().then(() => {
  void runSmokeTest()
    .catch((error: unknown) => {
      console.error(error)
      process.exitCode = 1
    })
    .finally(() => app.quit())
})
