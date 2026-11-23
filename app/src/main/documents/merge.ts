import { basename, extname } from 'path'
import { writeFile } from 'fs/promises'
import { PDFDocument } from 'pdf-lib'
import { describe, freePath, markProduced, outputFolder, readPdfDocument } from './files'
import type { MergedDocument } from '../../shared/types'

/**
 * Merges several PDF files into one, in the order they were given, and saves
 * the result in the Xpert folder. The user is asked nothing more: choosing the
 * files and pressing the button is the whole interaction.
 *
 * Everything happens on this computer. The source files are never modified.
 */
export async function mergePdfDocuments(filePaths: string[]): Promise<MergedDocument> {
  const merged = await PDFDocument.create()

  for (const filePath of filePaths) {
    const { document: source } = await readPdfDocument(filePath)
    const pages = await merged.copyPages(source, source.getPageIndices())
    for (const page of pages) {
      merged.addPage(page)
    }
  }

  const firstName = basename(filePaths[0], extname(filePaths[0]))
  const target = await freePath(await outputFolder(), firstName + ' - merged.pdf')

  await writeFile(target, await merged.save())
  markProduced(target)

  const written = await describe(target)
  return {
    ...written,
    pageCount: merged.getPageCount(),
    sourceCount: filePaths.length
  }
}
