export const SETTINGS_COPY = {
  title: 'Réglages',
  description: 'Personnalisez Xpert. Ces réglages restent sur cet ordinateur.',
  nameLabel: 'Votre prénom (facultatif)',
  textSizeLabel: 'Taille du texte',
  textSizes: [
    { value: 'normal', label: 'Normale' },
    { value: 'large', label: 'Grande' },
    { value: 'extra-large', label: 'Très grande' }
  ],
  save: 'Enregistrer les réglages',
  saved: 'Vos réglages ont été enregistrés sur cet ordinateur.',
  saveError: 'Vos réglages n’ont pas pu être enregistrés. Réessayez.',
  replay: 'Revoir la présentation',
  helpButton: 'Montre-moi comment',
  helpTitle: 'À propos de vos réglages',
  help: 'Votre prénom et la taille du texte sont enregistrés uniquement sur cet ordinateur. Vous pouvez les modifier à tout moment.'
} as const
