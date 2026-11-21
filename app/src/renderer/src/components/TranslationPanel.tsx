import { useState } from 'react'
import { TRANSLATION_COPY as copy } from '../copy/translation'
import type { ChosenDocument } from '../../../shared/types'

type OperationStatus =
  | { kind: 'idle' }
  | { kind: 'picking' }
  | { kind: 'guiding' }
  | { kind: 'guided'; source: ChosenDocument }
  | { kind: 'cancelled' }
  | { kind: 'failed'; message: string }

function TranslationPanel(): React.JSX.Element {
  const [operation, setOperation] = useState<OperationStatus>({ kind: 'idle' })
  const [showSteps, setShowSteps] = useState(false)

  const handleDoItForMe = async (): Promise<void> => {
    setOperation({ kind: 'picking' })
    let source: ChosenDocument | null
    try {
      source = await window.api.chooseDocument()
    } catch (error) {
      console.error(error)
      setOperation({ kind: 'failed', message: copy.chooseFailed })
      return
    }

    if (source === null) {
      setOperation({ kind: 'cancelled' })
      return
    }

    setOperation({ kind: 'guiding' })
    try {
      const outcome = await window.api.guideDocumentTranslation(source.path)
      setOperation(
        outcome.kind === 'guided'
          ? { kind: 'guided', source: outcome.source }
          : { kind: 'cancelled' }
      )
    } catch (error) {
      console.error(error)
      setOperation({ kind: 'failed', message: copy.guidanceFailed })
    }
  }

  const isBusy = operation.kind === 'picking' || operation.kind === 'guiding'

  return (
    <section className="xpert-section">
      <h2 className="xpert-section-title">{copy.title}</h2>
      <p className="xpert-explanation">{copy.explanation}</p>

      <div className="xpert-button-row">
        <button
          className="xpert-button"
          type="button"
          onClick={() => void handleDoItForMe()}
          disabled={isBusy}
        >
          {operation.kind === 'picking'
            ? copy.picking
            : operation.kind === 'guiding'
              ? copy.opening
              : copy.doItForMe}
        </button>
        <button
          className="xpert-button xpert-button-quiet"
          type="button"
          onClick={() => setShowSteps((shown) => !shown)}
        >
          {showSteps ? copy.hideSteps : copy.showMeHow}
        </button>
      </div>

      {operation.kind === 'picking' && (
        <p className="xpert-note" role="status">
          {copy.picking}
        </p>
      )}

      {operation.kind === 'guiding' && (
        <p className="xpert-note" role="status">
          {copy.opening}
        </p>
      )}

      {showSteps && (
        <div className="xpert-card">
          <p className="xpert-explanation">{copy.stepsTitle}</p>
          <ol className="xpert-steps">
            {copy.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      )}

      {operation.kind === 'guided' && (
        <div className="xpert-card">
          <div className="xpert-card-name">{operation.source.name}</div>
          <p className="xpert-explanation">{copy.guided}</p>
        </div>
      )}

      {operation.kind === 'cancelled' && <p className="xpert-note">{copy.cancelled}</p>}
      {operation.kind === 'failed' && <p className="xpert-error">{operation.message}</p>}
    </section>
  )
}

export default TranslationPanel
