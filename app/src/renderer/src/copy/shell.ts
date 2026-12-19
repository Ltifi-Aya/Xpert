export const SPACE_NAVIGATION = [
  { id: 'home', label: 'Accueil' },
  { id: 'documents', label: 'Documents' },
  { id: 'meetings', label: 'Réunions' },
  { id: 'timezones', label: 'Fuseaux horaires' },
  { id: 'computer', label: 'Ordinateur' },
  { id: 'guides', label: 'Guides' },
  { id: 'assistant', label: 'Assistant IA' },
  { id: 'security', label: 'Sécurité' },
  { id: 'settings', label: 'Réglages' }
] as const

export type WorkspaceId = Exclude<(typeof SPACE_NAVIGATION)[number]['id'], 'home'>
export type SpaceId = (typeof SPACE_NAVIGATION)[number]['id'] | 'help'

export const SHELL_COPY = {
  navigationLabel: 'Espaces de Xpert',
  helpButton: 'Aide-moi'
} as const
