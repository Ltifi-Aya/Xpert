import type { FeedbackScreen } from '../../../shared/feedback'

export const FEEDBACK_COPY = {
  openButton: 'Donner mon avis',
  title: 'Donner mon avis',
  description:
    'Votre avis reste sur cet ordinateur jusqu’à ce que vous décidiez de créer un fichier à joindre à un courriel.',
  anonymity:
    'Aucun nom, fichier ou capture n’est ajouté. N’écrivez pas votre nom ni d’informations personnelles dans le commentaire.',
  ratingLegend: 'Comment s’est passée cette expérience ?',
  ratings: [
    { value: 'positive', face: '🙂', label: 'Content' },
    { value: 'neutral', face: '😐', label: 'Moyen' },
    { value: 'negative', face: '🙁', label: 'Pas content' }
  ],
  commentLabel: 'Votre commentaire (facultatif)',
  commentPlaceholder: 'Qu’est-ce qui vous a aidé ou posé problème ?',
  screenLabel: 'Écran concerné',
  screens: {
    home: 'Accueil',
    documents: 'Documents',
    meetings: 'Réunions',
    timezones: 'Fuseaux horaires',
    computer: 'Ordinateur',
    guides: 'Guides',
    assistant: 'Assistant IA',
    security: 'Sécurité',
    settings: 'Réglages',
    help: 'Aide-moi',
    onboarding: 'Présentation de bienvenue'
  } satisfies Record<FeedbackScreen, string>,
  submit: 'Fais-le pour moi',
  submitting: 'Enregistrement…',
  submitError: 'Votre avis n’a pas pu être enregistré. Réessayez.',
  saved: 'Votre avis est enregistré uniquement sur cet ordinateur.',
  requiredRating: 'Choisissez un visage avant d’enregistrer votre avis.',
  showHow: 'Montre-moi comment',
  hideHow: 'Masquer les explications',
  how: 'Choisissez un visage et, si vous le souhaitez, écrivez un commentaire. Xpert enregistre uniquement votre avis, cet écran, la version de l’application et la date. Pour le partager, créez un fichier puis joignez-le vous-même à un courriel. Aucun avis n’est envoyé automatiquement.',
  close: 'Fermer',
  count: (count: number): string =>
    count === 1
      ? '1 avis enregistré sur cet ordinateur.'
      : `${count} avis enregistrés sur cet ordinateur.`,
  export: 'Envoyer mes avis à Aya',
  exporting: 'Préparation du fichier…',
  exportError: 'Le fichier des avis n’a pas pu être créé. Réessayez.',
  exported:
    'Le fichier est prêt. Vous pouvez le joindre à un courriel ; Xpert n’a envoyé aucun message.'
} as const
