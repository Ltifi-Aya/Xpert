export const TIMEZONES_COPY = {
  title: 'Mes fuseaux horaires',
  description:
    'Gardez l’heure de vos clients à portée de main et convertissez un horaire sans envoyer de données en ligne.',
  clientsTitle: 'Mes clients',
  clientsDescription: 'Les villes et les fuseaux enregistrés restent sur cet ordinateur.',
  cityLabel: 'Ville du client',
  cityPlaceholder: 'Ex. Montréal',
  timeZoneLabel: 'Fuseau horaire IANA',
  timeZonePlaceholder: 'Ex. America/Toronto',
  addCity: 'Ajouter cette ville',
  addingCity: 'Enregistrement…',
  removeCity: (name: string): string => `Retirer ${name}`,
  noCities: 'Ajoutez une ville pour voir son heure actuelle.',
  cityNight: 'Nuit',
  cityDay: 'Jour',
  invalidCity:
    'Saisissez un nom de ville et un fuseau IANA reconnu, par exemple « America/Toronto ».',
  citySaveFailed: 'Impossible d’enregistrer cette ville sur cet ordinateur.',
  duplicateCity: 'Cette ville est déjà enregistrée.',
  conversionTitle: 'Convertir une heure',
  conversionDescription:
    'Choisissez la date, l’heure locale du client et son fuseau. Le changement d’heure été/hiver est pris en compte.',
  clientTimeZoneLabel: 'Fuseau de départ',
  dateLabel: 'Date chez le client',
  timeLabel: 'Heure chez le client',
  convert: 'Convertir',
  resultLabel: 'Heure chez vous',
  conversionAmbiguous:
    'Cette heure se produit deux fois lors du passage à l’heure d’hiver. Xpert a choisi la première occurrence.',
  conversionFailed:
    'Cette date ou cette heure n’est pas valide dans ce fuseau. Vérifiez les informations saisies.',
  conversionNoClients: 'Vous pouvez convertir une heure en utilisant une ville ci-dessous.',
  remindersTitle: 'Mes rappels de réunion',
  reminderDescription:
    'Pour recevoir un rappel, gardez Xpert ouvert et autorisez les notifications Windows.',
  noReminders: 'Aucun rappel programmé.',
  reminderAt: (value: string): string => `Réunion prévue le ${value}`,
  cancelReminder: 'Annuler le rappel',
  reminderCancelled: 'Rappel annulé.',
  reminderError: 'Impossible de modifier ce rappel.',
  reminderLink: 'Lien de réunion détecté',
  reminderLinkDescription:
    'Xpert ne convertit automatiquement que les heures sans ambiguïté indiquées avec un fuseau (format calendrier ou ISO).',
  meetingReminderScheduled:
    'Le rappel Windows est programmé 15 minutes avant la réunion. Xpert doit rester ouvert.',
  meetingReminderTooSoon:
    'La réunion commence dans moins de 15 minutes. Un rappel 15 minutes avant ne peut plus être programmé.',
  scheduleReminder: 'Me le rappeler',
  schedulingReminder: 'Programmation…',
  timeNotRecognized:
    'L’heure n’a pas été reconnue. Collez une invitation calendrier ou un horaire ISO avec son fuseau.',
  localTimeZone: (timeZone: string): string => `Votre fuseau : ${timeZone}`,
  showMeHow: 'Montre-moi comment',
  hideSteps: 'Masquer les étapes',
  steps: [
    'Ajoutez le nom d’une ville et son fuseau horaire IANA, par exemple America/Toronto.',
    'Saisissez la date et l’heure telles qu’elles sont chez votre client, puis choisissez Convertir.',
    'Pour un rappel, collez une invitation contenant un horaire avec fuseau dans l’espace Réunions.'
  ],
  localOnly: 'Les villes, conversions et rappels sont conservés uniquement sur cet ordinateur.'
} as const
