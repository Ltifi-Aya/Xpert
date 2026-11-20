export const SPACE_NAVIGATION = [
  { id: 'home', label: 'Accueil' },
  { id: 'documents', label: 'Documents' },
  { id: 'meetings', label: 'Réunions' },
  { id: 'computer', label: 'Ordinateur' },
  { id: 'guides', label: 'Guides' },
  { id: 'assistant', label: 'Assistant IA' },
  { id: 'security', label: 'Sécurité' }
] as const

export type WorkspaceId = Exclude<(typeof SPACE_NAVIGATION)[number]['id'], 'home'>
export type SpaceId = (typeof SPACE_NAVIGATION)[number]['id'] | 'help'

export const SHELL_COPY = {
  navigationLabel: 'Espaces de Xpert',
  helpButton: 'Aide-moi',
  welcomeTitle: 'Bienvenue dans Xpert',
  welcomeDescription: 'Choisissez un espace pour commencer.',
  comingSoonTitle: 'Bientôt disponible',
  comingSoonDescription: 'Cet espace est en préparation.',
  documentsTitle: 'Vos documents',
  documentsDescription: 'Choisissez un outil pour travailler sur vos documents.',
  helpDescription: 'L’aide personnalisée de Xpert sera bientôt disponible.'
} as const
