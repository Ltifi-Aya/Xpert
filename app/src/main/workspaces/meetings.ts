import { BrowserWindow, dialog, ipcMain, session, shell } from 'electron'
import { is } from '@electron-toolkit/utils'
import { getMeetingProvider, isKnownMeetingUrl } from '../../shared/meetings'

export function registerMeetingHandlers(): void {
  session.defaultSession.setPermissionRequestHandler(
    async (webContents, permission, callback, details) => {
      const requestedMedia =
        permission === 'media' && 'mediaTypes' in details ? (details.mediaTypes ?? []) : []
      const origin = webContents.getURL()
      const isLocalApp =
        origin.startsWith('file://') ||
        (is.dev &&
          (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')))
      if (
        permission !== 'media' ||
        !requestedMedia.includes('audio') ||
        !requestedMedia.includes('video') ||
        !isLocalApp
      ) {
        callback(false)
        return
      }

      try {
        const options = {
          type: 'question' as const,
          title: 'Test local du micro et de la caméra',
          message: 'Autoriser Xpert à utiliser le micro et la caméra pour un aperçu local ?',
          detail: 'Rien ne sera enregistré ni envoyé. Vous pouvez arrêter le test à tout moment.',
          buttons: ['Autoriser', 'Refuser'],
          defaultId: 1,
          cancelId: 1,
          noLink: true
        }
        const parent = BrowserWindow.fromWebContents(webContents)
        const result = parent
          ? await dialog.showMessageBox(parent, options)
          : await dialog.showMessageBox(options)
        callback(result.response === 0)
      } catch (error) {
        console.error('Unable to request local media access', error)
        callback(false)
      }
    }
  )

  ipcMain.handle('meeting:open', async (event, value: unknown) => {
    if (!isKnownMeetingUrl(value)) {
      throw new Error('Ce lien ne ressemble pas à une invitation sécurisée connue.')
    }

    const options = {
      type: 'warning' as const,
      title: 'Ouvrir cette réunion dans le navigateur ?',
      message: `Xpert va ouvrir ce lien ${getMeetingProvider(value)} dans votre navigateur.`,
      detail:
        'Le service recevra le lien détecté et votre connexion si vous continuez. Xpert n’envoie pas le reste du texte collé. Vérifiez le lien avant de poursuivre.',
      buttons: ['Ouvrir le navigateur', 'Annuler'],
      defaultId: 1,
      cancelId: 1,
      noLink: true
    }
    const parent = BrowserWindow.fromWebContents(event.sender)
    const confirmation = parent
      ? await dialog.showMessageBox(parent, options)
      : await dialog.showMessageBox(options)
    if (confirmation.response !== 0) {
      return false
    }

    try {
      await shell.openExternal(value)
      return true
    } catch (error) {
      throw new Error('Xpert n’a pas pu ouvrir la réunion dans votre navigateur.', { cause: error })
    }
  })
}
