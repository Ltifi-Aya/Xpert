import { app } from 'electron'
import { join, basename, extname } from 'path'
import { readFile, stat, mkdir, access, writeFile } from 'fs/promises'
import { PDFDocument } from 'pdf-lib'
import type { ChosenDocument } from '../../shared/types'

/**
 * Files Xpert itself produced during this session.
 *
 * Opening a file means handing it to whatever program Windows associates with
 * it, so the renderer is not allowed to name an arbitrary path: it may only
 * ask to open something Xpert just created.
 */
const producedFiles = new Set<string>()

export function markProduced(filePath: string): void {
  producedFiles.add(filePath)
}

export function wasProduced(filePath: string): boolean {
  return producedFiles.has(filePath)
}

/** Reads what the file system knows about a file, without opening its content. */
export async function describe(filePath: string): Promise<ChosenDocument> {
  const stats = await stat(filePath)
  return { name: basename(filePath), path: filePath, size: stats.size }
}

export async function readPdfDocument(
  filePath: string
): Promise<{ bytes: Uint8Array; document: PDFDocument }> {
  const name = basename(filePath)
  let bytes: Uint8Array
  try {
    bytes = await readFile(filePath)
  } catch (error) {
    throw new Error(`Le fichier « ${name} » n’a pas pu être lu. Vérifiez qu’il est disponible.`, {
      cause: error
    })
  }

  try {
    return { bytes, document: await PDFDocument.load(bytes) }
  } catch (error) {
    const message =
      error instanceof Error && /encrypt|password/i.test(error.message)
        ? `Le PDF « ${name} » est protégé par un mot de passe. Déverrouillez-le avant de réessayer.`
        : `Le fichier « ${name} » n’est pas un PDF valide ou est endommagé.`
    throw new Error(message, { cause: error })
  }
}

export async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath)
    return true
  } catch {
    return false
  }
}

/** The one folder where Xpert puts everything it produces. */
export async function outputFolder(): Promise<string> {
  const folder = join(app.getPath('documents'), 'Xpert')
  await mkdir(folder, { recursive: true })
  return folder
}

function isAlreadyExistsError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'EEXIST'
}

/** Writes to the first free name, using exclusive creation to avoid overwrite races. */
export async function writeWithoutOverwrite(
  folder: string,
  fileName: string,
  contents: Uint8Array
): Promise<string> {
  const extension = extname(fileName)
  const stem = basename(fileName, extension)

  for (let attempt = 1; ; attempt++) {
    const candidateName = attempt === 1 ? fileName : `${stem} (${attempt})${extension}`
    const candidate = join(folder, candidateName)
    try {
      await writeFile(candidate, contents, { flag: 'wx' })
      return candidate
    } catch (error) {
      if (!isAlreadyExistsError(error)) {
        throw error
      }
    }
  }
}

/**
 * Picks a file name that is free, so a second run never silently destroys the
 * result of the first one.
 */
export async function freePath(folder: string, fileName: string): Promise<string> {
  const extension = extname(fileName)
  const stem = basename(fileName, extension)

  let candidate = join(folder, fileName)
  let attempt = 2
  while (await exists(candidate)) {
    candidate = join(folder, stem + ' (' + attempt + ')' + extension)
    attempt++
  }
  return candidate
}

/**
 * Files the user picked themselves through a system dialog in this session.
 *
 * The renderer may ask Xpert to act on one of these and on nothing else. It
 * never gets to name an arbitrary path on the disk, even one it somehow
 * learned about: the user's own choice is what authorises the access.
 */
const chosenFiles = new Set<string>()

export function markChosen(filePath: string): void {
  chosenFiles.add(filePath)
}

export function wasChosen(filePath: string): boolean {
  return chosenFiles.has(filePath)
}
