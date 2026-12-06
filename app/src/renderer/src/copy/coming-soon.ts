import type { WorkspaceId } from './shell'

export type PlannedSpaceId = Exclude<WorkspaceId, 'documents' | 'assistant' | 'trusted-contacts'>

export const COMING_SOON_COPY = {
  pageTitle: 'Bientôt disponible',
  spaces: {
    meetings: {
      title: 'Réunions',
      description:
        'Cet espace vous aidera bientôt à préparer vos réunions et à retrouver les informations qui s’y rapportent.'
    },
    computer: {
      title: 'Mon ordinateur',
      description:
        'Vous pourrez bientôt mieux comprendre ce qui occupe l’espace sur votre ordinateur.'
    },
    guides: {
      title: 'Guides',
      description: 'Vous y trouverez bientôt des explications pas à pas pour vos tâches courantes.'
    },
    security: {
      title: 'Sécurité',
      description:
        'Cet espace proposera bientôt des informations et des conseils pour protéger vos documents et votre ordinateur.'
    }
  } satisfies Record<PlannedSpaceId, { title: string; description: string }>,
  help: {
    title: 'Aide-moi',
    description: 'Vous pourrez bientôt décrire votre besoin à Xpert pour savoir par où commencer.'
  }
} as const
