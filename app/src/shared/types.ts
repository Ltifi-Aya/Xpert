/**
 * Types shared between the main process, the preload script and the renderer.
 * Keep this file free of any Node or browser API: it is compiled into all three.
 */

/** A document the user picked through the system file dialog. */
export interface ChosenDocument {
  /** File name with its extension, e.g. "contract.pdf". */
  name: string
  /** Absolute path on disk. Never shown as-is to the user. */
  path: string
  /** Size in bytes, as reported by the file system. */
  size: number
}

/** The single PDF produced by merging several source files. */
export interface MergedDocument {
  /** File name the user chose in the save dialog. */
  name: string
  /** Absolute path of the file written to disk. */
  path: string
  /** Size in bytes of the file written to disk. */
  size: number
  /** Number of pages in the merged document. */
  pageCount: number
  /** How many source files were merged into it. */
  sourceCount: number
}

/** Hard limits of local processing. Shown to the user, not just enforced. */
export const MERGE_LIMITS = {
  minFiles: 2,
  maxFiles: 20
} as const
