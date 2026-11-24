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

/** The original Word document and the new PDF produced from it. */
export interface WordConversionResult {
  source: ChosenDocument
  result: ChosenDocument
}

/** iLovePDF guidance never uploads the document from Xpert. */
export type WordGuidanceOutcome = { kind: 'guided'; source: ChosenDocument } | { kind: 'cancelled' }

/** DeepL guidance never uploads the document from Xpert. */
export type TranslationGuidanceOutcome =
  | { kind: 'guided'; source: ChosenDocument }
  | {
      kind: 'cancelled'
    }

/** Hard limits of local processing. Shown to the user, not just enforced. */
export const MERGE_LIMITS = {
  minFiles: 2,
  maxFiles: 20
} as const

/** The three ways Xpert can compress a PDF. See ADR 0004. */
export const COMPRESSION_MODES = ['guidance', 'maximum', 'standard'] as const

export type CompressionMode = (typeof COMPRESSION_MODES)[number]

/** Progress through a page- or image-by-image compression operation. */
export type CompressionProgress =
  | { kind: 'page'; pageNumber: number; pageCount: number }
  | { kind: 'image'; imageNumber: number; imageCount: number }

export const FRENCH_LAYOUT_TIP = '040c:0000040c'

export const ACCENTED_CHARACTERS = [
  { id: 'e-acute', character: 'É', altCode: '0201' },
  { id: 'e-grave', character: 'È', altCode: '0200' },
  { id: 'a-grave', character: 'À', altCode: '0192' },
  { id: 'c-cedilla', character: 'Ç', altCode: '0199' },
  { id: 'e-circumflex', character: 'Ê', altCode: '0202' },
  { id: 'o-circumflex', character: 'Ô', altCode: '0212' },
  { id: 'oe-ligature', character: 'Œ', altCode: '0140' },
  { id: 'left-guillemet', character: '«', altCode: '0171' },
  { id: 'right-guillemet', character: '»', altCode: '0187' },
  { id: 'euro', character: '€', altCode: '0128' }
] as const

export type AccentCharacterId = (typeof ACCENTED_CHARACTERS)[number]['id']

export const USEFUL_SHORTCUTS = [
  { id: 'copy', keys: 'Ctrl + C' },
  { id: 'paste', keys: 'Ctrl + V' },
  { id: 'undo', keys: 'Ctrl + Z' },
  { id: 'redo', keys: 'Ctrl + Y' },
  { id: 'switch-window', keys: 'Alt + Tab' },
  { id: 'screenshot', keys: 'Windows + Maj + S' },
  { id: 'file-explorer', keys: 'Windows + E' },
  { id: 'show-desktop', keys: 'Windows + D' }
] as const

export type UsefulShortcutId = (typeof USEFUL_SHORTCUTS)[number]['id']

export interface ComputerKeyboardLayout {
  languageTag: string
  inputMethodTip: string
}

export interface ComputerDiskUsage {
  drive: string
  sizeBytes: number
  freeBytes: number
}

export type ComputerErrorCode =
  'unsupported' | 'timeout' | 'system' | 'invalid-data' | 'invalid-request'

export type ComputerResult<T> = { ok: true; value: T } | { ok: false; error: ComputerErrorCode }

export type AddFrenchKeyboardResult = ComputerResult<'added' | 'already-available' | 'cancelled'>

/**
 * What came out of a compression attempt.
 *
 * A union rather than a result object with optional fields: "the browser was
 * opened" and "a smaller file was written" are different events, and the
 * screen must not be able to show both.
 */
export type CompressionOutcome =
  /** Guidance mode: the website was opened, Xpert produced nothing. */
  | { kind: 'guided'; source: ChosenDocument }
  /** The user declined the warning. Nothing happened at all. */
  | { kind: 'cancelled' }
  /** A smaller document was written to the Xpert folder. */
  | {
      kind: 'produced'
      mode: 'maximum' | 'standard'
      source: ChosenDocument
      result: ChosenDocument
      saved: number
      ignoredImageCount: number
    }
  /** The result was not smaller, so it was discarded and the original kept. */
  | {
      kind: 'no-gain'
      mode: 'maximum' | 'standard'
      source: ChosenDocument
      attemptedSize: number
      ignoredImageCount: number
    }
