export const GUIDES_COPY = {
  title: 'Guides des logiciels',
  description: 'Des étapes simples pour vos tâches courantes, sans modifier vos fichiers.',
  searchLabel: 'Rechercher une tâche',
  searchPlaceholder: 'Comment faire…',
  applicationLabel: 'Choisir un logiciel',
  noResults: 'Aucun guide ne correspond à cette recherche.',
  showMeHow: 'Montre-moi comment',
  hideSteps: 'Masquer les étapes',
  doItForMe: 'Fais-le pour moi',
  opening: 'Ouverture…',
  notInstalled: (name: string): string =>
    `${name} n’a pas été détecté sur cet ordinateur. Vous pouvez suivre les étapes du guide ou installer le logiciel depuis une source officielle.`,
  cancelled: 'Ouverture annulée. Le logiciel n’a pas été lancé.',
  openFailed: (name: string): string =>
    `Xpert n’a pas pu ouvrir ${name}. Vérifiez son installation et réessayez.`,
  openSucceeded: (name: string): string => `${name} s’ouvre. Xpert n’a pas modifié vos fichiers.`,
  toolsTitle: 'Des outils qui peuvent vous aider',
  canva: {
    name: 'Canva',
    does: 'Créer des présentations et des visuels à partir de modèles.',
    pricing:
      'Une offre gratuite et des offres payantes sont proposées; les fonctions et tarifs peuvent évoluer.',
    documents:
      'Les fichiers déposés sont transmis au service Canva et traités selon ses conditions et réglages. Vérifiez la politique de votre client avant d’y déposer un document confidentiel.'
  }
} as const
