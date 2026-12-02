import { useEffect, useRef, useState } from 'react'
import {
  ASSISTANT_LIMITS,
  type AssistantMessage,
  type AssistantStatus
} from '../../../shared/assistant'
import {
  ASSISTANT_COPY,
  assistantErrorMessage,
  assistantProviderName,
  type AssistantActionId
} from '../copy/assistant'

interface AssistantPanelProps {
  onOpenAction: (action: AssistantActionId) => void
}

interface ConversationEntry extends AssistantMessage {
  id: number
  mode?: 'live' | 'demo'
}

function AssistantPanel({ onOpenAction }: AssistantPanelProps): React.JSX.Element {
  const [status, setStatus] = useState<AssistantStatus | null>(null)
  const [messages, setMessages] = useState<ConversationEntry[]>([])
  const [question, setQuestion] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [actionPickerOpen, setActionPickerOpen] = useState(false)
  const [speakingMessage, setSpeakingMessage] = useState<number | null>(null)
  const nextId = useRef(0)

  useEffect(() => {
    let active = true
    void window.api
      .getAssistantStatus()
      .then((result) => {
        if (!active) {
          return
        }
        if (result.ok) {
          setStatus(result.status)
        } else {
          setError(assistantErrorMessage(result.code))
        }
      })
      .catch((caughtError: unknown) => {
        console.error(caughtError)
        if (active) {
          setError(assistantErrorMessage('unexpected'))
        }
      })
    return () => {
      active = false
      window.speechSynthesis?.cancel()
    }
  }, [])

  const sendQuestion = async (): Promise<void> => {
    const trimmedQuestion = question.trim()
    if (
      isLoading ||
      trimmedQuestion.length === 0 ||
      trimmedQuestion.length > ASSISTANT_LIMITS.maxQuestionLength
    ) {
      setError(assistantErrorMessage('invalid_request'))
      return
    }

    setError(null)
    setIsLoading(true)
    const requestHistory = messages
      .slice(-ASSISTANT_LIMITS.maxHistoryMessages)
      .map(({ role, content }) => ({
        role,
        content: content.slice(-ASSISTANT_LIMITS.maxHistoryMessageLength)
      }))
    const userMessage: ConversationEntry = {
      id: nextId.current++,
      role: 'user',
      content: trimmedQuestion
    }
    setMessages((current) => [...current, userMessage])
    setQuestion('')

    try {
      const result = await window.api.askAssistant({
        question: trimmedQuestion,
        history: requestHistory
      })
      if (!result.ok) {
        setMessages((current) => current.filter((message) => message.id !== userMessage.id))
        setQuestion(trimmedQuestion)
        setError(assistantErrorMessage(result.code))
        return
      }
      const assistantMessage: ConversationEntry = {
        id: nextId.current++,
        role: 'assistant',
        content: result.response.answer,
        mode: result.response.mode
      }
      setMessages((current) => [...current, assistantMessage])
      if (result.response.mode === 'demo') {
        setStatus({ mode: 'demo', provider: null })
      } else if (status?.mode === 'demo') {
        const refreshedStatus = await window.api.getAssistantStatus()
        if (refreshedStatus.ok) {
          setStatus(refreshedStatus.status)
        }
      }
    } catch (caughtError) {
      console.error(caughtError)
      setError(assistantErrorMessage('unexpected'))
    } finally {
      setIsLoading(false)
    }
  }

  const clearConversation = (): void => {
    window.speechSynthesis?.cancel()
    setSpeakingMessage(null)
    setMessages([])
    setQuestion('')
    setError(null)
  }

  const toggleSpeech = (messageId: number, content: string): void => {
    if (typeof window.speechSynthesis === 'undefined') {
      setError(ASSISTANT_COPY.voiceUnavailable)
      return
    }
    if (speakingMessage === messageId) {
      window.speechSynthesis.cancel()
      setSpeakingMessage(null)
      return
    }
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(content)
    utterance.lang = 'fr-FR'
    utterance.onend = () => setSpeakingMessage(null)
    utterance.onerror = (event) => {
      setSpeakingMessage(null)
      if (event.error !== 'canceled' && event.error !== 'interrupted') {
        setError(ASSISTANT_COPY.voiceFailed)
      }
    }
    setSpeakingMessage(messageId)
    window.speechSynthesis.speak(utterance)
  }

  const warning =
    status?.mode === 'demo'
      ? ASSISTANT_COPY.offlineWarning
      : status?.mode === 'live' && status.provider !== null
        ? `${ASSISTANT_COPY.onlineWarning} Fournisseur configuré : ${assistantProviderName(status.provider)}.`
        : ASSISTANT_COPY.onlineWarning

  const handleOpenAction = (action: AssistantActionId): void => {
    setActionPickerOpen(false)
    onOpenAction(action)
  }

  return (
    <section className="workspace-page assistant-page">
      <header className="screen-heading">
        <h1>{ASSISTANT_COPY.title}</h1>
        <p>{ASSISTANT_COPY.description}</p>
      </header>

      <section className="workspace-card assistant-card" aria-label={ASSISTANT_COPY.title}>
        <p className="assistant-privacy-warning" role="note">
          {warning}
        </p>
        <p className="workspace-note">{ASSISTANT_COPY.localVoice}</p>

        <div className="assistant-conversation" aria-live="polite" aria-relevant="additions">
          {messages.length === 0 && (
            <p className="assistant-empty">{ASSISTANT_COPY.emptyConversation}</p>
          )}
          {messages.map((message) => (
            <article
              className={`assistant-message assistant-message-${message.role}`}
              key={message.id}
            >
              <h2>{message.role === 'user' ? 'Votre question' : 'Réponse de Xpert'}</h2>
              {message.mode === 'demo' && (
                <p className="assistant-demo-label">{ASSISTANT_COPY.demoLabel}</p>
              )}
              <p className="assistant-message-content">{message.content}</p>
              {message.role === 'assistant' && (
                <button
                  className="xpert-button xpert-button-quiet"
                  type="button"
                  onClick={() => toggleSpeech(message.id, message.content)}
                >
                  {speakingMessage === message.id
                    ? ASSISTANT_COPY.stopReading
                    : ASSISTANT_COPY.readAloud}
                </button>
              )}
            </article>
          ))}
          {isLoading && <p role="status">{ASSISTANT_COPY.sending}</p>}
        </div>

        <form
          className="assistant-composer"
          onSubmit={(event) => {
            event.preventDefault()
            void sendQuestion()
          }}
        >
          <label className="workspace-label" htmlFor="assistant-question">
            {ASSISTANT_COPY.questionLabel}
          </label>
          <textarea
            id="assistant-question"
            className="assistant-question-input"
            rows={4}
            maxLength={ASSISTANT_LIMITS.maxQuestionLength}
            placeholder={ASSISTANT_COPY.questionPlaceholder}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
          />
          <div className="workspace-actions assistant-actions">
            <button
              className="xpert-button"
              type="submit"
              disabled={isLoading || question.trim().length === 0}
            >
              {isLoading ? ASSISTANT_COPY.sending : ASSISTANT_COPY.showMeHow}
            </button>
            <button
              className="xpert-button xpert-button-quiet"
              type="button"
              aria-expanded={actionPickerOpen}
              onClick={() => setActionPickerOpen((open) => !open)}
            >
              {ASSISTANT_COPY.doItForMe}
            </button>
            <button
              className="xpert-button xpert-button-quiet"
              type="button"
              disabled={isLoading}
              onClick={clearConversation}
            >
              {ASSISTANT_COPY.clearConversation}
            </button>
          </div>
        </form>

        {actionPickerOpen && (
          <section className="assistant-actions-picker" aria-labelledby="assistant-actions-title">
            <h2 id="assistant-actions-title">{ASSISTANT_COPY.actionsTitle}</h2>
            <p>{ASSISTANT_COPY.actionsDescription}</p>
            <div className="assistant-action-list">
              {ASSISTANT_COPY.actions.map((action) => (
                <button
                  className="assistant-action-option"
                  key={action.id}
                  type="button"
                  onClick={() => handleOpenAction(action.id)}
                >
                  <strong>{action.title}</strong>
                  <span>{action.description}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {messages.length === 0 && (
          <section className="assistant-examples" aria-labelledby="assistant-examples-title">
            <h2 id="assistant-examples-title">{ASSISTANT_COPY.examplesLabel}</h2>
            <p>{ASSISTANT_COPY.examplesHint}</p>
            <div className="assistant-example-list">
              {ASSISTANT_COPY.examples.map((example) => (
                <button key={example} type="button" onClick={() => setQuestion(example)}>
                  {example}
                </button>
              ))}
            </div>
          </section>
        )}

        {error !== null && (
          <p className="workspace-error" role="alert">
            {error}
          </p>
        )}
      </section>
    </section>
  )
}

export default AssistantPanel
