import type { AssistantFailureCode } from '../../../shared/assistant'

export type AssistantActionId = 'compress' | 'merge' | 'word' | 'guides'

export const ASSISTANT_COPY = {
  title: 'Assistant IA',
  description:
    'Posez votre question avec vos mots. Vous recevrez une réponse claire, étape par étape.',
  onlineWarning:
    "Votre question est envoyée à un service en ligne. N'y collez pas d'informations confidentielles.",
  offlineWarning:
    "Aucune clé de service n'est configurée. Votre question reste sur cet ordinateur et seule une réponse de démonstration s'affiche. N'y collez pas d'informations confidentielles.",
  questionLabel: 'Votre question',
  questionPlaceholder: 'Par exemple : comment faire pour… ?',
  showMeHow: 'Montre-moi comment',
  doItForMe: 'Fais-le pour moi',
  clearConversation: 'Effacer la conversation',
  sending: 'Une réponse arrive…',
  emptyConversation: 'Votre conversation apparaîtra ici.',
  examplesLabel: 'Exemples de questions',
  examplesHint: 'Choisir un exemple le copie dans le champ sans l’envoyer.',
  examples: [
    'Comment compresser un PDF sans modifier l’original ?',
    'Comment partager mon écran pendant une réunion Teams ?',
    'Où trouver mes fichiers téléchargés sous Windows ?',
    'Comment repérer un lien suspect dans un courriel ?'
  ],
  localVoice: 'La lecture à voix haute utilise la voix installée sur cet ordinateur.',
  readAloud: 'Lire la réponse à voix haute',
  stopReading: 'Arrêter la lecture',
  voiceUnavailable: 'La lecture à voix haute n’est pas disponible sur cet ordinateur.',
  voiceFailed: 'La lecture à voix haute a été interrompue. Vous pouvez réessayer.',
  demoLabel: 'Réponse de démonstration',
  actionsTitle: 'Actions déjà prises en charge par Xpert',
  actionsDescription:
    'Choisissez une action réellement disponible. Xpert ne clique pas à votre place dans les autres logiciels.',
  actions: [
    {
      id: 'compress',
      title: 'Alléger un PDF',
      description: 'Choisir un fichier et créer une version allégée.'
    },
    {
      id: 'merge',
      title: 'Assembler des PDF',
      description: 'Choisir plusieurs fichiers et créer un nouveau PDF.'
    },
    {
      id: 'word',
      title: 'Convertir Word en PDF',
      description: 'Choisir un document Word et créer un nouveau PDF.'
    },
    {
      id: 'guides',
      title: 'Ouvrir les guides des logiciels',
      description: 'Trouver les étapes pour Word, Excel, PowerPoint, Teams ou Outlook.'
    }
  ] satisfies { id: AssistantActionId; title: string; description: string }[],
  backendUnavailable:
    'Le service local de Xpert ne répond pas. Démarrez le backend puis réessayez.',
  noConnection: 'Aucune connexion au service en ligne. Vérifiez votre connexion Internet.',
  providerUnavailable:
    'Le service d’IA est momentanément indisponible. Réessayez un peu plus tard.',
  dailyLimit: 'Vous avez atteint la limite quotidienne de questions. Réessayez demain.',
  limitUnavailable:
    'Xpert n’a pas pu vérifier la limite quotidienne. Aucune question n’a été envoyée.',
  timeout: 'Le service a mis trop de temps à répondre. Vérifiez votre connexion et réessayez.',
  consentDeclined: 'Envoi annulé. Votre question n’a pas été envoyée.',
  invalidRequest: 'La question est vide ou trop longue. Modifiez-la puis réessayez.',
  softwareDetectionFailed:
    'Xpert n’a pas pu vérifier les logiciels installés. Aucun message n’a été envoyé.',
  unexpected: 'Une erreur inattendue est survenue. Réessayez.'
} as const

export function assistantErrorMessage(code: AssistantFailureCode): string {
  const messages: Record<AssistantFailureCode, string> = {
    backend_unavailable: ASSISTANT_COPY.backendUnavailable,
    no_connection: ASSISTANT_COPY.noConnection,
    provider_unavailable: ASSISTANT_COPY.providerUnavailable,
    daily_limit: ASSISTANT_COPY.dailyLimit,
    timeout: ASSISTANT_COPY.timeout,
    consent_declined: ASSISTANT_COPY.consentDeclined,
    invalid_request: ASSISTANT_COPY.invalidRequest,
    limit_unavailable: ASSISTANT_COPY.limitUnavailable,
    software_detection_failed: ASSISTANT_COPY.softwareDetectionFailed,
    unexpected: ASSISTANT_COPY.unexpected
  }
  return messages[code]
}

export function assistantProviderName(provider: 'mistral' | 'anthropic' | 'openai'): string {
  const names = { mistral: 'Mistral', anthropic: 'Anthropic', openai: 'OpenAI' }
  return names[provider]
}
