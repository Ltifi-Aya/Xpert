import type { UsefulShortcutId } from '../../../shared/types'

export const COMPUTER_COPY = {
  pageTitle: 'Mon ordinateur',
  pageDescription:
    'Comprenez les réglages et l’espace disque de votre PC. Xpert ne supprime aucun fichier et ne transmet aucune information.',
  refresh: 'Actualiser',
  loading: 'Lecture des informations Windows…',
  doItForMe: 'Fais-le pour moi',
  showMeHow: 'Montre-moi comment',
  hideSteps: 'Masquer les étapes',
  keyboard: {
    title: 'Langue du clavier',
    description:
      'Claviers configurés pour votre compte Windows. Cette lecture ne nécessite pas de droits administrateur.',
    listLabel: 'Claviers configurés',
    readyLabel: 'Déjà disponible',
    available: 'Le clavier français est déjà disponible.',
    added: 'Le clavier français a été ajouté à votre compte Windows.',
    cancelled: 'Aucun changement n’a été effectué.',
    empty: 'Aucun clavier configuré n’a été trouvé.',
    unknownLayout: (languageTag: string, inputMethodTip: string) =>
      `${languageTag} · disposition ${inputMethodTip}`,
    layoutNames: {
      '040c:0000040c': 'Français (France)',
      '0409:00000409': 'Anglais (États-Unis)',
      '0809:00000809': 'Anglais (Royaume-Uni)'
    },
    guide: [
      'Appuyez sur Windows + Espace pour passer d’un clavier configuré à l’autre.',
      'Pour gérer les claviers : Paramètres > Heure et langue > Langue et région.',
      'Pour annuler l’ajout de Xpert, ouvrez les options de Français et retirez le clavier.'
    ]
  },
  accents: {
    title: 'Lettres et signes accentués',
    description:
      'Copiez un caractère ou apprenez à le saisir avec son code Alt Windows (pavé numérique requis).',
    copied: 'Copié ! Collez-la avec Ctrl + V',
    characterLabel: (character: string) => `Caractère ${character}`,
    guide: (character: string, altCode: string) =>
      `Maintenez Alt, tapez ${altCode} sur le pavé numérique, puis relâchez Alt pour écrire ${character}.`,
    keypadNote:
      'Utilisez les chiffres du pavé numérique, pas ceux de la rangée supérieure du clavier.'
  },
  disk: {
    title: 'Espace disque',
    description: 'Utilisation des lecteurs locaux de ce PC.',
    loading: 'Lecture de l’espace disque…',
    noDrives: 'Aucun lecteur local n’a été trouvé.',
    driveLabel: (drive: string) => `Lecteur ${drive}`,
    used: 'Utilisé',
    free: 'Libre',
    full: 'Presque plein',
    healthy: 'Tout va bien',
    usageLabel: (drive: string) => `Espace utilisé sur le lecteur ${drive}`,
    storageOpened: 'Les paramètres Stockage de Windows ont été ouverts.',
    guide: [
      'Dans Paramètres > Système > Stockage, ouvrez les catégories pour voir ce qui prend de la place.',
      'Dans les Fichiers temporaires, vérifiez chaque élément avant de choisir quoi supprimer.',
      'Dans l’Explorateur de fichiers, ouvrez un dossier en affichage Détails et cliquez sur Taille pour repérer les gros fichiers.',
      'Xpert ne supprime aucun fichier. Vérifiez le contenu et l’utilité d’un fichier avant de le supprimer vous-même.'
    ]
  },
  shortcuts: {
    title: 'Raccourcis utiles',
    description:
      'Le bouton « Fais-le pour moi » copie le raccourci ; Xpert ne l’exécute pas dans une autre application.',
    copied: 'Raccourci copié. Utilisez-le dans l’application souhaitée.',
    items: {
      copy: {
        title: 'Copier',
        explanation: 'Copie le texte ou l’élément sélectionné.',
        steps: 'Sélectionnez le contenu, maintenez Ctrl et appuyez sur C.'
      },
      paste: {
        title: 'Coller',
        explanation: 'Colle le contenu du presse-papiers.',
        steps: 'Placez le curseur à l’endroit voulu, maintenez Ctrl et appuyez sur V.'
      },
      undo: {
        title: 'Annuler',
        explanation: 'Annule la dernière action dans de nombreuses applications.',
        steps: 'Dans l’application, maintenez Ctrl et appuyez sur Z.'
      },
      redo: {
        title: 'Rétablir',
        explanation: 'Rétablit l’action qui vient d’être annulée.',
        steps: 'Après avoir annulé une action, maintenez Ctrl et appuyez sur Y.'
      },
      'switch-window': {
        title: 'Changer de fenêtre',
        explanation: 'Passe à une autre fenêtre ouverte.',
        steps:
          'Maintenez Alt, appuyez plusieurs fois sur Tab, puis relâchez Alt sur la fenêtre voulue.'
      },
      screenshot: {
        title: 'Capture d’écran',
        explanation: 'Sélectionne une zone de l’écran à capturer.',
        steps: 'Maintenez Windows et Maj, appuyez sur S, puis sélectionnez la zone à capturer.'
      },
      'file-explorer': {
        title: 'Explorateur de fichiers',
        explanation: 'Ouvre une fenêtre de l’Explorateur de fichiers.',
        steps: 'Maintenez la touche Windows et appuyez sur E.'
      },
      'show-desktop': {
        title: 'Afficher le Bureau',
        explanation: 'Réduit les fenêtres pour afficher le Bureau.',
        steps: 'Maintenez la touche Windows et appuyez sur D. Répétez pour restaurer les fenêtres.'
      }
    } satisfies Record<UsefulShortcutId, { title: string; explanation: string; steps: string }>
  },
  nativeConfirmation: {
    title: 'Ajouter le clavier français ?',
    message: 'Autoriser Xpert à ajouter le clavier Français (France) ?',
    detail:
      'Cela modifie les préférences de langue de votre compte Windows, sans installer de logiciel et sans droits administrateur. Vous pourrez retirer ce clavier dans Paramètres > Heure et langue > Langue et région.',
    buttons: ['Annuler', 'Ajouter le clavier']
  },
  errors: {
    unsupported: 'Cette fonction est disponible uniquement sur Windows.',
    timeout: 'Windows met trop de temps à répondre. Réessayez dans quelques instants.',
    system: 'Windows n’a pas pu fournir cette information ou effectuer cette action.',
    'invalid-data': 'Windows a renvoyé des informations incomplètes. Réessayez.',
    'invalid-request': 'Cette action n’a pas pu être effectuée. Réessayez.',
    unexpected: 'Une erreur inattendue est survenue. Vous pouvez réessayer.'
  }
} as const
