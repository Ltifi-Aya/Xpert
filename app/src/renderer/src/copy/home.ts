import type { WorkspaceId } from './shell'

export const HOME_COPY = {
  greeting: 'Bonjour, bienvenue dans Xpert.',
  prompt: 'Que souhaitez-vous faire aujourd’hui ?',
  descriptions: {
    documents: 'Assembler, alléger, convertir ou traduire vos documents.',
    meetings: 'Repérer les liens d’invitation, préparer la réunion et tester vos appareils.',
    computer: 'Bientôt : mieux comprendre ce qui occupe l’espace sur votre ordinateur.',
    guides: 'Bientôt : suivre des explications pas à pas pour vos tâches courantes.',
    assistant: 'Bientôt : obtenir de l’aide pour avancer sur vos tâches professionnelles.',
    security: 'Bientôt : découvrir des conseils pour protéger vos documents et votre ordinateur.'
  } satisfies Record<WorkspaceId, string>,
  status: {
    documents: 'Prêt',
    meetings: 'Prêt',
    computer: 'Aperçu',
    guides: 'Aperçu',
    assistant: 'Aperçu',
    security: 'Aperçu'
  } satisfies Record<WorkspaceId, string>,
  tipTitle: 'Astuce du jour',
  nextTip: 'Astuce suivante',
  tips: [
    'Avant d’utiliser un service en ligne, vérifiez si votre document contient des informations confidentielles.',
    'Les outils de compression de Xpert créent un nouveau PDF sans remplacer l’original.',
    'Avec la compression standard, le texte du PDF reste sélectionnable et consultable.'
  ]
} as const
