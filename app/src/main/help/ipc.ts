import {
  BrowserWindow,
  desktopCapturer,
  dialog,
  ipcMain,
  session,
  type MessageBoxOptions
} from 'electron'

function assertHelperName(value: unknown): string {
  if (typeof value !== 'string') {
    throw new Error('Le prénom de votre proche est invalide.')
  }
  const name = value.trim().replace(/\s+/g, ' ').slice(0, 60)
  if (name.length === 0) {
    throw new Error('Le prénom de votre proche est invalide.')
  }
  return name
}

export function registerHelpHandlers(): void {
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width: 1, height: 1 }
      })
      if (sources.length === 0) {
        callback({})
        return
      }

      const options: MessageBoxOptions = {
        type: 'question',
        title: 'Choisir un écran',
        message: 'Quel écran souhaitez-vous partager ?',
        buttons: [...sources.map((source) => source.name), 'Annuler'],
        defaultId: 0,
        cancelId: sources.length,
        noLink: true
      }
      const parent = BrowserWindow.getFocusedWindow()
      const result = parent
        ? await dialog.showMessageBox(parent, options)
        : await dialog.showMessageBox(options)
      const source = sources[result.response]
      callback(source ? { video: source } : {})
    } catch (error) {
      console.error('Unable to select a screen to share', error)
      callback({})
    }
  })

  ipcMain.handle('help:confirm-screen-share', async (event, value: unknown) => {
    const helperName = assertHelperName(value)
    const options: MessageBoxOptions = {
      type: 'question',
      title: 'Demande de partage d’écran',
      message: `${helperName} veut voir votre écran. Accepter ?`,
      buttons: ['Accepter', 'Refuser'],
      defaultId: 1,
      cancelId: 1,
      noLink: true
    }
    const parent = BrowserWindow.fromWebContents(event.sender)
    const result = parent
      ? await dialog.showMessageBox(parent, options)
      : await dialog.showMessageBox(options)
    return result.response === 0
  })
}
