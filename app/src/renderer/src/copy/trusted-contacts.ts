export const TRUSTED_CONTACTS_COPY = {
  pageTitle: 'Mes proches',
  pageDescription:
    'Appairez cet appareil à une personne de confiance. Vous pourrez ensuite demander de l’aide sans dicter de code.',
  localOnlyWarning: (origin: string) =>
    `Le serveur configuré (${origin}) est local à cet ordinateur. Pour joindre un proche sur un autre ordinateur, un service HTTPS/WSS distant devra être configuré et déployé.`,
  assistedTab: 'Sur cet appareil',
  caregiverTab: 'Comme aidant',
  deviceTitle: 'Ajouter un proche',
  deviceDescription:
    'Demandez à votre proche aidant de créer un code d’invitation, puis saisissez-le ici une seule fois.',
  invitationCodeLabel: 'Code d’invitation',
  deviceNameLabel: 'Nom de cet appareil',
  pair: 'Fais-le pour moi : ajouter ce proche',
  pairedTitle: 'Vos proches de confiance',
  noContacts: 'Aucun proche n’est encore associé à cet appareil.',
  remove: 'Retirer',
  revokeDevice: 'Révoquer cet appareil',
  revokeWarning:
    'Cette révocation empêchera vos proches de recevoir de nouvelles demandes depuis cet appareil.',
  caregiverTitle: 'Compte aidant',
  caregiverDescription:
    'Connectez-vous ou créez un compte pour inviter une personne qui utilise Xpert.',
  emailLabel: 'Adresse e-mail',
  passwordLabel: 'Mot de passe (12 caractères minimum)',
  login: 'Fais-le pour moi : me connecter',
  register: 'Fais-le pour moi : créer un compte',
  logout: 'Se déconnecter',
  invite: 'Fais-le pour moi : créer un code',
  connectEvents: 'Recevoir les demandes en temps réel',
  invitationTitle: 'Code à transmettre à votre proche',
  inviteExpiry: 'Ce code ne peut être utilisé qu’une fois et expire dans 24 heures.',
  incomingTitle: 'Demandes d’aide reçues',
  accept: 'Accepter et aider',
  monitoringUnavailable:
    'Ouvrez « Comme aidant » après chaque démarrage de Xpert pour activer la réception des demandes.',
  monitoringReady:
    'Réception activée. Gardez Xpert ouvert pour afficher les demandes et les notifications Windows.',
  helpPreventTitle: 'Prévenir mes proches',
  helpPreventDescription:
    'Vos proches connectés recevront une demande. Ils ne verront votre écran qu’après votre accord.',
  helpPrevent: 'Fais-le pour moi : prévenir mes proches',
  helpFallback: 'Utiliser un code de session en secours',
  helpFallbackTitle: 'Code de session de secours',
  createSessionCode: 'Créer un code de session',
  waitingForCaregiver: 'Demande envoyée. En attente de la réponse d’un proche…',
  cancelRequest: 'Annuler la demande',
  openContacts: 'Ouvrir Mes proches',
  accountSteps: [
    'Connectez-vous ou créez votre compte aidant avec votre adresse e-mail.',
    'Créez un code d’invitation et transmettez-le à votre proche.',
    'Quand une demande arrive, acceptez-la ici. Le partage d’écran ne commence qu’après l’accord natif de votre proche.'
  ],
  pairingSteps: [
    'Demandez à votre proche aidant de créer un code dans son espace « Comme aidant ».',
    'Saisissez ce code une seule fois sur cet appareil.',
    'Pour votre confidentialité, vos proches ne verront votre écran qu’après votre confirmation native.'
  ],
  showSteps: 'Montre-moi comment',
  hideSteps: 'Masquer les étapes',
  unavailable: 'Le service des proches est indisponible. Réessayez plus tard.'
} as const
