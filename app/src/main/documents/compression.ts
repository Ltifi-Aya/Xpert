import { guideToOnlineCompression } from './strategies/guidance'
import { compressMaximumDocument } from './strategies/maximum'
import { compressStandardDocument } from './strategies/standard'
import type { CompressionMode, CompressionOutcome, CompressionProgress } from '../../shared/types'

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
  filePath: string,
  onProgress: (progress: CompressionProgress) => void
): Promise<CompressionOutcome> {
  switch (mode) {
    case 'guidance':
      return guideToOnlineCompression(filePath)
    case 'maximum':
      return compressMaximumDocument(filePath, onProgress)
    case 'standard':
      return compressStandardDocument(filePath, onProgress)
  }
}
