import { guideToOnlineCompression } from './strategies/guidance'
import type { CompressionMode, CompressionOutcome } from '../../shared/types'

/**
 * The single entry point for compression, whatever the mode.
 *
 * Each mode is a strategy with the same signature, so the screen, the
 * validation and the before/after measurement are written once. Adding the
 * maximum and standard modes means adding a branch here and a file next to
 * guidance.ts, and nothing else.
 */
export async function compressDocument(
  mode: CompressionMode,
  filePath: string
): Promise<CompressionOutcome> {
  switch (mode) {
    case 'guidance':
      return guideToOnlineCompression(filePath)
    case 'maximum':
      throw new Error('Maximum compression is not available yet.')
    case 'standard':
      throw new Error('Standard compression is not available yet.')
  }
}
