export const SECURITY_COPY = {
  title: 'Vérifier et protéger',
  description:
    'Ces vérifications s’exécutent localement, sans requête réseau. Elles donnent des repères, pas une garantie.',
  linkTitle: 'Vérifier un lien suspect',
  linkLabel: 'Adresse à vérifier',
  linkPlaceholder: 'Collez une adresse web ici…',
  checkLink: 'Fais-le pour moi',
  linkHow: 'Montre-moi comment',
  linkHowSteps: [
    'Lisez le nom de domaine de droite à gauche, juste avant le premier /.',
    'Comparez-le avec l’adresse officielle, sans suivre le lien reçu.',
    'Méfiez-vous des fautes, des caractères inattendus, des adresses IP et des raccourcisseurs.'
  ],
  clearLink: 'Effacer',
  verdicts: {
    safe: 'Semble sûr',
    caution: 'Prudence',
    dangerous: 'Dangereux'
  },
  noLink: 'Saisissez une adresse web à vérifier.',
  linkDisclaimer: 'Cette vérification ne garantit rien, en cas de doute, ne cliquez pas.',
  passwordTitle: 'Tester la solidité d’un mot de passe',
  passwordDescription:
    'Le mot de passe est évalué sur cet appareil. Il n’est ni enregistré ni envoyé.',
  passwordLabel: 'Mot de passe à évaluer',
  checkPassword: 'Fais-le pour moi',
  passwordHow: 'Montre-moi comment',
  passwordHowSteps: [
    'Choisissez une phrase longue et imprévisible ou laissez un gestionnaire créer un mot de passe unique.',
    'N’utilisez pas le même mot de passe sur plusieurs comptes et ne le partagez pas.',
    'Activez l’authentification à plusieurs facteurs lorsque c’est possible.'
  ],
  clearPassword: 'Effacer le champ',
  passwordStrength: ['Très faible', 'Faible', 'Moyen', 'Fort', 'Très fort'],
  passwordNoInput: 'Saisissez un mot de passe pour obtenir une évaluation locale.',
  scoreContext:
    'Cette estimation n’est pas une garantie : un mot de passe unique et une authentification à plusieurs facteurs ajoutent une protection.',
  referencesTitle: 'Fiches pratiques',
  cards: [
    {
      title: 'Reconnaître un e-mail piège',
      steps: [
        'Vérifiez l’adresse complète de l’expéditeur, pas seulement son nom affiché.',
        'Méfiez-vous de l’urgence, des demandes inhabituelles et des pièces jointes inattendues.',
        'Ne suivez pas un lien du message pour vous connecter : ouvrez vous-même le site officiel.',
        'En cas de doute, confirmez la demande avec la personne par un autre moyen.'
      ]
    },
    {
      title: 'Choisir et retenir ses mots de passe',
      steps: [
        'Utilisez un mot de passe différent pour chaque compte, idéalement une phrase longue et imprévisible.',
        'Un gestionnaire peut créer et retenir des mots de passe uniques. Comparez Bitwarden, KeePassXC et 1Password selon vos besoins, votre budget et vos règles professionnelles.',
        'Vérifiez les tarifs, les options de récupération, le partage et le stockage avant de choisir. Xpert ne recommande aucun fournisseur.',
        'Activez l’authentification à plusieurs facteurs quand elle est proposée.'
      ]
    },
    {
      title: 'Protéger un document client',
      steps: [
        'Suivez les règles de votre client et de votre organisation sur les données, le stockage et le partage.',
        'Ne déposez pas un document confidentiel dans un service en ligne sans autorisation et sans comprendre où il sera stocké.',
        'Partagez uniquement avec les personnes nécessaires, avec une date d’expiration si possible.',
        'Utilisez un canal approuvé et une protection adaptée; un mot de passe envoyé avec le fichier par le même canal protège peu.'
      ]
    }
  ],
  noPlaintext: 'Le champ reste masqué. Le mot de passe n’est pas conservé par Xpert.',
  error: 'Impossible d’effectuer cette vérification locale. Réessayez avec une adresse valide.',
  passwordError: 'Impossible d’évaluer ce mot de passe localement. Effacez le champ et réessayez.',
  verdictReasons: (reasons: string[]): string[] =>
    reasons.length > 0 ? reasons : ['Aucun signal de risque connu n’a été détecté.']
} as const
