export const MEETINGS_COPY = {
  title: 'Préparer une réunion',
  description:
    'Collez un lien ou le texte de votre invitation. Xpert repère les liens de réunion Teams, Zoom, Google Meet et Webex.',
  invitationLabel: 'Lien ou texte de l’invitation',
  invitationPlaceholder: 'Collez ici le lien ou le texte de votre invitation…',
  notFound: 'Aucun lien de réunion détecté. Vérifiez le texte de votre invitation.',
  unknownLink: 'Ce lien ne ressemble pas à une vraie invitation d’un service pris en charge.',
  insecureLink: 'Le lien utilise HTTP au lieu de HTTPS. Ne l’ouvrez pas sans l’avoir vérifié.',
  foundService: (service: string): string => `Service détecté : ${service}`,
  doItForMe: 'Rejoindre ma réunion',
  showMeHow: 'Montre-moi comment',
  opening: 'Ouverture de la réunion…',
  opened: 'La réunion s’ouvre dans votre navigateur. La connexion se fait avec le service choisi.',
  cancelled: 'Ouverture annulée. Aucune page de réunion n’a été ouverte.',
  openFailed: 'Xpert n’a pas pu ouvrir la réunion. Vérifiez votre navigateur et réessayez.',
  showSteps: 'Afficher les étapes',
  hideSteps: 'Masquer les étapes',
  controlsTitle: 'Fiches pratiques',
  controlsNote: 'Les noms des commandes peuvent varier légèrement selon la version du logiciel.',
  controls: {
    Teams: [
      {
        title: 'Partager son écran',
        text: 'Dans les commandes de réunion, choisissez Partager, puis une fenêtre ou un écran.'
      },
      {
        title: 'Couper ou activer le micro',
        text: 'Sélectionnez l’icône du micro dans la barre de réunion et vérifiez son état.'
      },
      {
        title: 'Lever la main',
        text: 'Ouvrez Réactions dans les commandes, puis choisissez Lever la main.'
      }
    ],
    Zoom: [
      {
        title: 'Partager son écran',
        text: 'Choisissez Partager l’écran dans la barre de réunion, puis sélectionnez ce que vous voulez présenter.'
      },
      {
        title: 'Couper ou activer le micro',
        text: 'Sélectionnez l’icône du micro en bas de la fenêtre Zoom.'
      },
      { title: 'Lever la main', text: 'Ouvrez Réactions, puis sélectionnez Lever la main.' }
    ],
    'Google Meet': [
      {
        title: 'Partager son écran',
        text: 'Sélectionnez Présenter maintenant et choisissez un onglet, une fenêtre ou l’écran entier.'
      },
      {
        title: 'Couper ou activer le micro',
        text: 'Sélectionnez l’icône du micro dans la barre de commandes.'
      },
      { title: 'Lever la main', text: 'Ouvrez Réactions, puis sélectionnez Lever la main.' }
    ],
    Webex: [
      {
        title: 'Partager son écran',
        text: 'Sélectionnez Partager, puis choisissez une fenêtre ou un écran à présenter.'
      },
      {
        title: 'Couper ou activer le micro',
        text: 'Sélectionnez l’icône du micro dans les commandes de la réunion.'
      },
      { title: 'Lever la main', text: 'Ouvrez Plus ou Réactions, puis choisissez Lever la main.' }
    ]
  },
  howTo: {
    Teams: [
      'Ouvrez le lien d’invitation dans votre navigateur ou dans Microsoft Teams.',
      'Choisissez Rejoindre la réunion, puis autorisez le micro ou la caméra si vous le souhaitez.',
      'Vérifiez votre nom et vos réglages, puis sélectionnez Rejoindre maintenant.'
    ],
    Zoom: [
      'Ouvrez le lien Zoom dans votre navigateur ou dans l’application Zoom.',
      'Si une demande apparaît, choisissez Rejoindre depuis le navigateur ou ouvrir Zoom.',
      'Réglez votre audio et votre vidéo, puis rejoignez la réunion.'
    ],
    'Google Meet': [
      'Ouvrez le lien dans Google Meet et connectez-vous si le service le demande.',
      'Vérifiez le micro et la caméra dans l’aperçu.',
      'Sélectionnez Demander à participer ou Participer à la réunion.'
    ],
    Webex: [
      'Ouvrez le lien Webex dans votre navigateur ou dans l’application Webex.',
      'Saisissez votre nom si nécessaire, puis vérifiez votre audio et votre vidéo.',
      'Sélectionnez Rejoindre la réunion.'
    ]
  },
  deviceTitle: 'Tester mon micro et ma caméra',
  deviceDescription:
    'Le test affiche la caméra et mesure le niveau sonore du micro. Xpert ne les enregistre pas et ne les envoie pas.',
  startingDeviceTest: 'Demande d’autorisation…',
  startDeviceTest: 'Démarrer le test',
  stopDeviceTest: 'Arrêter le test',
  cameraLabel: 'Aperçu de la caméra',
  microphoneLabel: 'Niveau du micro',
  deviceUnavailable:
    'Impossible d’accéder au micro ou à la caméra. Vérifiez les autorisations de l’application et qu’aucune autre application ne les utilise.',
  localOnly: 'Le test reste sur cet appareil. Rien n’est enregistré ni envoyé.',
  readinessTitle: 'Êtes-vous prêt pour votre réunion ?',
  readinessDescription:
    'Xpert vérifie la présence des appareils et des informations locales de Windows, sans modifier de réglage. Le test du micro et de la caméra ci-dessous vérifie leur fonctionnement.',
  checkReadiness: 'Je suis prêt ?',
  checkingReadiness: 'Vérification en cours…',
  readinessFailed:
    'La vérification a échoué. Vérifiez que Windows fonctionne correctement, puis réessayez.',
  readinessPass: 'Tout semble prêt.',
  readinessItems: {
    internet: 'Connexion Internet',
    microphone: 'Microphone détecté',
    camera: 'Caméra détectée',
    battery: 'Batterie et chargeur',
    update: 'Redémarrage Windows Update'
  },
  readinessOk: 'Prêt',
  readinessWarning: 'À vérifier',
  networkQuality: {
    good: 'Qualité estimée bonne',
    fair: 'Qualité estimée moyenne',
    poor: 'Connexion lente',
    offline: 'Aucune connexion Internet détectée',
    unknown: 'Qualité de la connexion inconnue'
  },
  networkSpeed: (speed: number): string => `Vitesse de liaison détectée : ${speed} Mbit/s`,
  noMicrophone: 'Aucun microphone actif n’a été détecté par Windows.',
  noCamera: 'Aucune caméra active n’a été détectée par Windows.',
  batteryStatus: (percent: number): string => `Batterie à ${percent} %`,
  noBattery: 'Aucune batterie détectée (ordinateur probablement branché au secteur).',
  charging: 'Chargeur branché',
  notCharging: 'Chargeur non détecté. Branchez-le avant la réunion.',
  chargingUnknown: 'État du chargeur inconnu.',
  pendingRestart: 'Un redémarrage Windows Update est en attente.',
  noPendingRestart: 'Aucun redémarrage Windows Update en attente.',
  openSettings: 'Fais-le pour moi',
  showReadinessSteps: 'Montre-moi comment',
  hideReadinessSteps: 'Masquer les étapes',
  readinessSteps: {
    internet: [
      'Vérifiez le Wi-Fi ou branchez le câble réseau.',
      'Ouvrez une page web que vous connaissez pour confirmer l’accès à Internet.'
    ],
    microphone: [
      'Branchez ou allumez votre micro.',
      'Dans les réglages Windows, autorisez l’accès au microphone pour les applications.'
    ],
    camera: [
      'Branchez ou ouvrez le cache de votre caméra.',
      'Dans les réglages Windows, autorisez l’accès à la caméra pour les applications.'
    ],
    battery: ['Branchez le chargeur avant de rejoindre la réunion.'],
    update: [
      'Dans Windows Update, choisissez une heure de redémarrage ou les heures d’activité.',
      'Ne redémarrez pas avant votre réunion si vous n’avez pas enregistré votre travail.'
    ]
  },
  settingFailed: 'Impossible d’ouvrir les réglages Windows. Ouvrez-les depuis le menu Démarrer.',
  meetingTimeConverted: (localTime: string, timeZone: string): string =>
    `Heure convertie automatiquement chez vous : ${localTime} (${timeZone}).`,
  timeNotRecognized:
    'L’heure n’a pas été reconnue. Collez une invitation calendrier ou un horaire ISO avec son fuseau.',
  reminderLinkDescription:
    'Xpert ne convertit que les heures sans ambiguïté indiquées avec un fuseau horaire (format calendrier ou ISO).',
  scheduleReminder: 'Me le rappeler',
  schedulingReminder: 'Programmation…',
  meetingReminderScheduled:
    'Le rappel Windows est programmé 15 minutes avant la réunion. Xpert doit rester ouvert.',
  meetingReminderTooSoon:
    'La réunion commence dans moins de 15 minutes. Un rappel 15 minutes avant ne peut plus être programmé.'
} as const
