export const WORD_TO_PDF_COPY = {
  title: 'Word en PDF',
  chooseDocument: 'Choisir un document Word',
  picking: 'Ouverture…',
  selected: 'Document sélectionné',
  doItForMe: 'Fais-le pour moi',
  showMeHow: 'Montre-moi comment',
  converting: 'Conversion en cours…',
  openingWebsite: 'Ouverture du site…',
  checkingWord: 'Vérification de Microsoft Word…',
  wordReady: 'Microsoft Word est disponible sur cet ordinateur.',
  wordMissingTitle: 'Microsoft Word n’est pas installé',
  wordMissing:
    'Xpert ne peut pas convertir ce document automatiquement sans Microsoft Word. Choisissez « Montre-moi comment » pour ouvrir iLovePDF après un avertissement. Xpert ne transmettra pas le document à votre place.',
  wordDetectionFailed:
    'Xpert n’a pas pu vérifier si Microsoft Word est installé. La conversion automatique est indisponible tant que cette vérification n’a pas abouti.',
  chooseFailed: 'Le document Word n’a pas pu être ouvert.',
  readOnly:
    'Word ouvre l’original en lecture seule. Xpert enregistre un nouveau PDF dans votre dossier Documents\\Xpert et ne remplace jamais un fichier existant.',
  conversionComplete: 'Le PDF est prêt. Le document Word d’origine n’a pas été modifié.',
  conversionFailed:
    'Word n’a pas pu convertir ce document. Vérifiez qu’il s’agit d’un fichier Word valide et qu’il n’est pas protégé par un mot de passe. L’original n’a pas été modifié.',
  guidanceComplete:
    'La page iLovePDF est ouverte dans votre navigateur. Xpert n’a rien envoyé ; vous choisissez vous-même si vous souhaitez y déposer le document.',
  guidanceFailed: 'La page iLovePDF n’a pas pu être ouverte.',
  cancelled: 'Opération annulée. Aucune page n’a été ouverte et aucun document n’a été envoyé.',
  showPdf: 'Afficher le PDF dans son dossier',
  revealFailed: 'Le nouveau PDF n’a pas pu être affiché dans son dossier.',
  pdfLabel: 'Nouveau PDF',
  originalLabel: 'Original',
  stepsTitle: 'Pour convertir le document sur iLovePDF :',
  steps: [
    'Sur la page iLovePDF, choisissez le document Word à convertir.',
    'Attendez la fin de la conversion puis téléchargez le PDF.',
    'Le PDF téléchargé se trouve généralement dans votre dossier Téléchargements.',
    'Le document est envoyé à un service en ligne. N’y envoyez pas de document confidentiel ou client.'
  ]
} as const
