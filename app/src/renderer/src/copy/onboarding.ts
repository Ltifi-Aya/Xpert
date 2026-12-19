export const ONBOARDING_COPY = {
  skip: 'Passer',
  back: 'Précédent',
  next: 'Continuer',
  finish: 'Terminer',
  progress: (step: number): string => `Étape ${step} sur 4`,
  welcomeTitle: 'Bienvenue dans Xpert',
  welcomeDescription:
    'Xpert vous accompagne dans les outils numériques de vos missions, avec des explications simples et des actions guidées.',
  nameTitle: 'Comment voulez-vous qu’on vous appelle ?',
  nameDescription:
    'Votre prénom apparaîtra sur votre page d’accueil. Vous pourrez le modifier dans Réglages.',
  nameLabel: 'Votre prénom (facultatif)',
  textSizeTitle: 'Choisissez la taille du texte',
  textSizeDescription:
    'Ce réglage s’applique à toute l’application et reste modifiable dans Réglages.',
  textSizes: [
    { value: 'normal', label: 'Normale', sample: 'Un texte facile à lire.' },
    { value: 'large', label: 'Grande', sample: 'Un texte facile à lire.' },
    { value: 'extra-large', label: 'Très grande', sample: 'Un texte facile à lire.' }
  ],
  choicesTitle: 'Vous gardez toujours le choix',
  choicesDescription:
    'Pour chaque outil, choisissez entre une action guidée et des étapes à suivre vous-même.',
  doItForMe: 'Fais-le pour moi',
  doItForMeDescription: 'Xpert réalise l’action disponible après votre accord.',
  showMeHow: 'Montre-moi comment',
  showMeHowDescription: 'Suivez des explications claires, étape par étape.',
  privacyPromise: 'Vos fichiers restent sur votre ordinateur.'
} as const
