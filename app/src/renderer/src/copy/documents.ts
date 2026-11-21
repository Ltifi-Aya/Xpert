export const DOCUMENT_TOOLS = [
  {
    id: 'compress',
    title: 'Alléger un PDF',
    description: 'Choisissez parmi trois modes de compression.'
  },
  {
    id: 'merge',
    title: 'Assembler des PDF',
    description: 'Réunissez plusieurs fichiers PDF dans un nouveau document.'
  },
  {
    id: 'word',
    title: 'Word en PDF',
    description: 'Convertissez un document Word en PDF.'
  },
  {
    id: 'translate',
    title: 'Traduire un document',
    description: 'Suivez les étapes pour traduire un document avec DeepL.'
  }
] as const

export type DocumentToolId = (typeof DOCUMENT_TOOLS)[number]['id']

export const DOCUMENTS_COPY = {
  pageTitle: 'Mes documents',
  pageDescription: 'Choisissez un outil pour travailler sur vos documents.',
  toolsLabel: 'Outils pour les documents',
  merge: {
    title: 'Assembler des PDF',
    chooseFiles: 'Choisir des fichiers PDF',
    filesLabel: 'Fichiers à assembler, dans leur ordre d’assemblage',
    opening: 'Ouverture…',
    showMeHow: 'Montre-moi comment',
    hideSteps: 'Masquer les étapes',
    doItForMe: 'Fais-le pour moi',
    chooseFailed: 'Ces fichiers n’ont pas pu être lus.',
    merging: 'Assemblage en cours…',
    filesDescription:
      'Les fichiers seront assemblés dans cet ordre. Les originaux ne seront pas modifiés.',
    minFiles: (count: number) => `Choisissez au moins ${count} fichiers pour continuer.`,
    mergeFailed: 'Les fichiers n’ont pas pu être assemblés.',
    result: (fileCount: number, pageCount: number) =>
      `${fileCount} fichiers assemblés en un document de ${pageCount} pages. Le résultat a été enregistré dans le dossier Xpert. Les originaux n’ont pas été modifiés.`,
    pageCount: 'Pages',
    size: 'Taille',
    openResult: 'Ouvrir le document',
    showLocation: 'Afficher son emplacement',
    openFailed: 'Le document n’a pas pu être ouvert.',
    revealFailed: 'L’emplacement du document n’a pas pu être affiché.',
    progress: 'Assemblage des fichiers en cours.',
    steps: [
      'Choisissez au moins deux fichiers PDF.',
      'Vérifiez leur ordre dans la liste.',
      'Sélectionnez « Fais-le pour moi » pour créer un nouveau document.',
      'Les fichiers d’origine ne sont pas modifiés.'
    ]
  }
} as const
