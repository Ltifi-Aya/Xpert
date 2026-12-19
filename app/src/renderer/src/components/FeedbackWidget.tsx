import { useEffect, useRef, useState } from 'react'
import type {
  FeedbackInput,
  FeedbackRating,
  FeedbackRecord,
  FeedbackScreen
} from '../../../shared/feedback'
import { FEEDBACK_COPY } from '../copy/feedback'

interface FeedbackWidgetProps {
  screen: FeedbackScreen
}

function FeedbackWidget({ screen }: FeedbackWidgetProps): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const [rating, setRating] = useState<FeedbackRating | ''>('')
  const [comment, setComment] = useState('')
  const [feedback, setFeedback] = useState<FeedbackRecord[]>([])
  const [loadingFeedback, setLoadingFeedback] = useState(false)
  const [working, setWorking] = useState(false)
  const [showHow, setShowHow] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) {
      return
    }
    if (open && !dialog.open) {
      dialog.showModal()
      void window.api
        .getFeedback()
        .then((records) => setFeedback(records))
        .catch((loadError: unknown) => {
          console.error(loadError)
          setError(
            loadError instanceof Error && loadError.message
              ? loadError.message
              : 'Xpert n’a pas pu lire les avis conservés sur cet ordinateur.'
          )
        })
        .finally(() => setLoadingFeedback(false))
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  const submit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    setStatus(null)
    setError(null)
    if (rating === '') {
      setError(FEEDBACK_COPY.requiredRating)
      return
    }
    setWorking(true)
    const request: FeedbackInput = { rating, comment, screen }
    try {
      const saved = await window.api.saveFeedback(request)
      setFeedback((current) => [...current, saved])
      setComment('')
      setRating('')
      setStatus(FEEDBACK_COPY.saved)
    } catch (saveError) {
      console.error(saveError)
      setError(
        saveError instanceof Error && saveError.message
          ? saveError.message
          : FEEDBACK_COPY.submitError
      )
    } finally {
      setWorking(false)
    }
  }

  const exportFeedback = async (): Promise<void> => {
    setWorking(true)
    setStatus(null)
    setError(null)
    try {
      const result = await window.api.exportFeedback()
      if (result === 'saved') {
        setStatus(FEEDBACK_COPY.exported)
      }
    } catch (exportError) {
      console.error(exportError)
      setError(
        exportError instanceof Error && exportError.message
          ? exportError.message
          : FEEDBACK_COPY.exportError
      )
    } finally {
      setWorking(false)
    }
  }

  const openFeedback = (): void => {
    setLoadingFeedback(true)
    setStatus(null)
    setError(null)
    setOpen(true)
  }

  return (
    <>
      <button
        className="feedback-trigger"
        type="button"
        aria-haspopup="dialog"
        onClick={openFeedback}
      >
        {FEEDBACK_COPY.openButton}
      </button>
      <dialog
        ref={dialogRef}
        className="feedback-dialog"
        aria-labelledby="feedback-title"
        onClose={() => setOpen(false)}
      >
        <div className="feedback-dialog-content">
          <header className="feedback-heading">
            <h2 id="feedback-title">{FEEDBACK_COPY.title}</h2>
            <button type="button" className="feedback-close" onClick={() => setOpen(false)}>
              {FEEDBACK_COPY.close}
            </button>
          </header>
          <p>{FEEDBACK_COPY.description}</p>
          <p className="feedback-privacy">{FEEDBACK_COPY.anonymity}</p>

          <form onSubmit={(event) => void submit(event)}>
            <fieldset className="feedback-ratings">
              <legend>{FEEDBACK_COPY.ratingLegend}</legend>
              <div className="feedback-faces">
                {FEEDBACK_COPY.ratings.map((option) => (
                  <label className="feedback-face-option" key={option.value}>
                    <input
                      type="radio"
                      name="feedback-rating"
                      value={option.value}
                      checked={rating === option.value}
                      onChange={() => setRating(option.value)}
                    />
                    <span className="feedback-face" aria-hidden="true">
                      {option.face}
                    </span>
                    <span>{option.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <label htmlFor="feedback-comment">{FEEDBACK_COPY.commentLabel}</label>
            <textarea
              id="feedback-comment"
              maxLength={2000}
              rows={4}
              placeholder={FEEDBACK_COPY.commentPlaceholder}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
            />
            <p className="feedback-screen">
              {FEEDBACK_COPY.screenLabel} : {FEEDBACK_COPY.screens[screen]}
            </p>
            <div className="workspace-actions">
              <button type="submit" className="xpert-button" disabled={working || loadingFeedback}>
                {working ? FEEDBACK_COPY.submitting : FEEDBACK_COPY.submit}
              </button>
              <button
                type="button"
                className="xpert-button xpert-button-quiet"
                aria-expanded={showHow}
                onClick={() => setShowHow((current) => !current)}
              >
                {showHow ? FEEDBACK_COPY.hideHow : FEEDBACK_COPY.showHow}
              </button>
            </div>
          </form>

          {showHow && <p className="workspace-note">{FEEDBACK_COPY.how}</p>}
          {loadingFeedback && <p role="status">Chargement des avis…</p>}
          {feedback.length > 0 && <p>{FEEDBACK_COPY.count(feedback.length)}</p>}
          {status !== null && (
            <p className="workspace-status" role="status">
              {status}
            </p>
          )}
          {error !== null && (
            <p className="workspace-error" role="alert">
              {error}
            </p>
          )}

          <button
            type="button"
            className="xpert-button feedback-export"
            onClick={() => void exportFeedback()}
            disabled={working || loadingFeedback || feedback.length === 0}
          >
            {working ? FEEDBACK_COPY.exporting : FEEDBACK_COPY.export}
          </button>
        </div>
      </dialog>
    </>
  )
}

export default FeedbackWidget
