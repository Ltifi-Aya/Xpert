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

/** How much smaller the result is, as a positive percentage when it shrank. */
export function savedPercent(before: number, after: number): number {
  if (before <= 0) {
    return 0
  }
  return Math.round(((before - after) / before) * 100)
}
