import { app, shell, BrowserWindow, ipcMain, dialog } from 'electron'
import { join, basename, extname } from 'path'
import { readFile, writeFile, stat, mkdir, access } from 'fs/promises'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { PDFDocument } from 'pdf-lib'
import icon from '../../resources/icon.png?asset'
import { MERGE_LIMITS, type ChosenDocument, type MergedDocument } from '../shared/types'

/**
 * Files Xpert itself produced during this session.
 *
 * Opening a file means handing it to whatever program Windows associates with
 * it, so the renderer is not allowed to name an arbitrary path: it may only
 * ask to open something Xpert just created.
 */
const producedFiles = new Set<string>()

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

/** Reads what the file system knows about a file, without opening its content. */
async function describe(filePath: string): Promise<ChosenDocument> {
  const stats = await stat(filePath)
  return { name: basename(filePath), path: filePath, size: stats.size }
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath)
    return true
  } catch {
    return false
  }
}

/** The one folder where Xpert puts everything it produces. */
async function outputFolder(): Promise<string> {
  const folder = join(app.getPath('documents'), 'Xpert')
  await mkdir(folder, { recursive: true })
  return folder
}

/**
 * Picks a file name that is free, so a second run never silently destroys the
 * result of the first one.
 */
async function freePath(folder: string, fileName: string): Promise<string> {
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
 * Opens the system file dialog and describes the document the user picked.
 *
 * Returns null when the user closes the dialog without choosing anything:
 * cancelling is a normal outcome, not an error.
 */
async function chooseDocument(): Promise<ChosenDocument | null> {
  const result = await dialog.showOpenDialog({
    title: 'Choose a document',
    properties: ['openFile'],
    filters: [
      { name: 'Documents', extensions: ['pdf', 'doc', 'docx', 'odt', 'rtf', 'txt'] },
      { name: 'All files', extensions: ['*'] }
    ]
  })

  if (result.canceled || result.filePaths.length === 0) {
    return null
  }

  return describe(result.filePaths[0])
}

/** Same dialog, but accepting several PDF files at once. */
async function choosePdfDocuments(): Promise<ChosenDocument[]> {
  const result = await dialog.showOpenDialog({
    title: 'Choose the PDF files to merge',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'PDF files', extensions: ['pdf'] }]
  })

  if (result.canceled) {
    return []
  }

  return Promise.all(result.filePaths.map(describe))
}

/**
 * Merges several PDF files into one, in the order they were given, and saves
 * the result in the Xpert folder. The user is asked nothing more: choosing the
 * files and pressing the button is the whole interaction.
 *
 * Everything happens on this computer. The source files are never modified.
 */
async function mergePdfDocuments(filePaths: string[]): Promise<MergedDocument> {
  const merged = await PDFDocument.create()

  for (const filePath of filePaths) {
    let source: PDFDocument
    try {
      source = await PDFDocument.load(await readFile(filePath))
    } catch {
      // The most common cause by far is a password-protected document, and the
      // user can act on that. A stack trace tells them nothing.
      throw new Error(
        'The file ' + basename(filePath) + ' could not be read. It may be password-protected.'
      )
    }

    const pages = await merged.copyPages(source, source.getPageIndices())
    for (const page of pages) {
      merged.addPage(page)
    }
  }

  const firstName = basename(filePaths[0], extname(filePaths[0]))
  const target = await freePath(await outputFolder(), firstName + ' - merged.pdf')

  await writeFile(target, await merged.save())
  producedFiles.add(target)

  const written = await describe(target)
  return {
    ...written,
    pageCount: merged.getPageCount(),
    sourceCount: filePaths.length
  }
}

/**
 * Checks an argument that came from the renderer before acting on it.
 *
 * The renderer is the untrusted side: it runs web code, and a compromised page
 * could call this channel with anything. The main process holds the file
 * system, so it validates instead of trusting.
 */
function assertFilePaths(value: unknown): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error('doc:merge expects an array of file paths.')
  }
  if (value.length < MERGE_LIMITS.minFiles) {
    throw new Error('Merging needs at least ' + MERGE_LIMITS.minFiles + ' files.')
  }
  if (value.length > MERGE_LIMITS.maxFiles) {
    throw new Error('Merging is limited to ' + MERGE_LIMITS.maxFiles + ' files at a time.')
  }
  return value as string[]
}

/** Only a file Xpert produced in this session may be opened or revealed. */
function assertProducedFile(value: unknown): string {
  if (typeof value !== 'string' || !producedFiles.has(value)) {
    throw new Error('Xpert can only open a document it produced itself.')
  }
  return value
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // The renderer can only reach the file system through these channels.
  ipcMain.handle('doc:choose', () => chooseDocument())
  ipcMain.handle('doc:choose-pdfs', () => choosePdfDocuments())
  ipcMain.handle('doc:merge', (_event, filePaths: unknown) =>
    mergePdfDocuments(assertFilePaths(filePaths))
  )
  ipcMain.handle('doc:open', (_event, filePath: unknown) =>
    shell.openPath(assertProducedFile(filePath))
  )
  ipcMain.handle('doc:reveal', (_event, filePath: unknown) => {
    shell.showItemInFolder(assertProducedFile(filePath))
  })

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
