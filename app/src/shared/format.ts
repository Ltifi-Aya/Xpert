/**
 * Human-readable file sizes. Lives in shared/ because the main process writes
 * them into warning dialogs and the renderer displays them: one formatting
 * rule, so the same file never shows two different sizes.
 */
export function formatSize(bytes: number): string {
  if (bytes < 1024) {
    return bytes + ' B'
  }
  if (bytes < 1024 * 1024) {
    return (bytes / 1024).toFixed(1) + ' kB'
  }
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

export function formatDiskSpace(bytes: number): string {
  const units = ['o', 'Ko', 'Mo', 'Go', 'To']
  let value = bytes
  let unitIndex = 0

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex++
  }

  return unitIndex === 0
    ? `${value} ${units[unitIndex]}`
    : `${value.toFixed(1)} ${units[unitIndex]}`
}

/** How much smaller the result is, as a positive percentage when it shrank. */
export function savedPercent(before: number, after: number): number {
  if (before <= 0) {
    return 0
  }
  return Math.round(((before - after) / before) * 100)
}
