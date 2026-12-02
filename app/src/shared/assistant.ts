export const ASSISTANT_LIMITS = {
  maxQuestionLength: 2000,
  maxHistoryMessages: 6,
  maxHistoryMessageLength: 4000
} as const

export type AssistantProviderName = 'mistral' | 'anthropic' | 'openai'
export type AssistantRole = 'user' | 'assistant'

export interface AssistantMessage {
  role: AssistantRole
  content: string
}

export interface AssistantRequest {
  question: string
  history: AssistantMessage[]
}

export interface AssistantStatus {
  mode: 'live' | 'demo'
  provider: AssistantProviderName | null
}

export interface AssistantAnswer {
  answer: string
  mode: 'live' | 'demo'
}

export type AssistantFailureCode =
  | 'backend_unavailable'
  | 'no_connection'
  | 'provider_unavailable'
  | 'daily_limit'
  | 'timeout'
  | 'consent_declined'
  | 'invalid_request'
  | 'limit_unavailable'
  | 'software_detection_failed'
  | 'unexpected'

export type AssistantStatusResult =
  { ok: true; status: AssistantStatus } | { ok: false; code: AssistantFailureCode }

export type AssistantAnswerResult =
  { ok: true; response: AssistantAnswer } | { ok: false; code: AssistantFailureCode }

export class AssistantRequestValidationError extends Error {
  constructor() {
    super('La question ne respecte pas le format attendu.')
  }
}

export function validateAssistantRequest(value: unknown): AssistantRequest {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new AssistantRequestValidationError()
  }

  const record = value as Record<string, unknown>
  if (Object.keys(record).some((key) => key !== 'question' && key !== 'history')) {
    throw new AssistantRequestValidationError()
  }

  if (typeof record.question !== 'string') {
    throw new AssistantRequestValidationError()
  }
  const question = record.question.trim()
  if (question.length === 0 || question.length > ASSISTANT_LIMITS.maxQuestionLength) {
    throw new AssistantRequestValidationError()
  }

  const historyValue = record.history ?? []
  if (!Array.isArray(historyValue) || historyValue.length > ASSISTANT_LIMITS.maxHistoryMessages) {
    throw new AssistantRequestValidationError()
  }

  const history = historyValue.map((item): AssistantMessage => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw new AssistantRequestValidationError()
    }
    const message = item as Record<string, unknown>
    if (
      (message.role !== 'user' && message.role !== 'assistant') ||
      typeof message.content !== 'string'
    ) {
      throw new AssistantRequestValidationError()
    }
    const content = message.content.trim()
    if (content.length === 0 || content.length > ASSISTANT_LIMITS.maxHistoryMessageLength) {
      throw new AssistantRequestValidationError()
    }
    return { role: message.role, content: content }
  })

  return { question, history }
}

export function parseAssistantStatus(value: unknown): AssistantStatus {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Invalid assistant status.')
  }
  const record = value as Record<string, unknown>
  const provider = record.provider
  const validProvider =
    provider === null || provider === 'mistral' || provider === 'anthropic' || provider === 'openai'
  if (!validProvider || (record.mode !== 'live' && record.mode !== 'demo')) {
    throw new Error('Invalid assistant status.')
  }
  if ((record.mode === 'demo') !== (provider === null)) {
    throw new Error('Invalid assistant status.')
  }
  return { mode: record.mode, provider }
}

export function parseAssistantAnswer(value: unknown): AssistantAnswer {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Invalid assistant response.')
  }
  const record = value as Record<string, unknown>
  if (
    typeof record.answer !== 'string' ||
    record.answer.trim().length === 0 ||
    (record.mode !== 'live' && record.mode !== 'demo')
  ) {
    throw new Error('Invalid assistant response.')
  }
  return { answer: record.answer.trim(), mode: record.mode }
}
