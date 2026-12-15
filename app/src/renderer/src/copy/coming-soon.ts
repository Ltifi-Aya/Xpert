import type { WorkspaceId } from './shell'

export type PlannedSpaceId = Extract<WorkspaceId, 'computer'>

export const COMING_SOON_COPY = {
  pageTitle: 'Bientôt disponible',
  spaces: {
    computer: {
      title: 'Mon ordinateur',
      description:
        'Vous pourrez bientôt mieux comprendre ce qui occupe l’espace sur votre ordinateur.'
    }
  } satisfies Record<PlannedSpaceId, { title: string; description: string }>,
  help: {
    title: 'Aide-moi',
    description: 'Vous pourrez bientôt décrire votre besoin à Xpert pour savoir par où commencer.'
  }
} as const
