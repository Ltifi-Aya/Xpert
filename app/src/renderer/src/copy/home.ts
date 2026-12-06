import type { WorkspaceId } from './shell'

export const HOME_COPY = {
  greeting: 'Bonjour, bienvenue dans Xpert.',
  prompt: 'Que souhaitez-vous faire aujourd’hui ?',
  descriptions: {
    documents: 'Assembler, alléger, convertir ou traduire vos documents.',
    meetings: 'Repérer les liens d’invitation, préparer la réunion et tester vos appareils.',
    computer: 'Bientôt : mieux comprendre ce qui occupe l’espace sur votre ordinateur.',
    'trusted-contacts': 'Ajouter des proches de confiance et recevoir les demandes d’aide.',
    guides: 'Trouver des guides pas à pas pour Word, Excel, PowerPoint, Teams et Outlook.',
    assistant: 'Poser une question en français et recevoir des étapes claires et adaptées.',
    security: 'Vérifier des liens et mots de passe localement et découvrir des conseils pratiques.'
  } satisfies Record<WorkspaceId, string>,
  status: {
    documents: 'Prêt',
    meetings: 'Prêt',
    computer: 'Aperçu',
    'trusted-contacts': 'Prêt',
    guides: 'Prêt',
    assistant: 'Prêt',
    security: 'Prêt'
  } satisfies Record<WorkspaceId, string>,
  tipTitle: 'Astuce du jour',
  nextTip: 'Astuce suivante',
  tips: [
    'Avant d’utiliser un service en ligne, vérifiez si votre document contient des informations confidentielles.',
    'Les outils de compression de Xpert créent un nouveau PDF sans remplacer l’original.',
    'Avec la compression standard, le texte du PDF reste sélectionnable et consultable.'
  ]
} as const
