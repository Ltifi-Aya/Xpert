import { useEffect, useState } from 'react'
import { WORD_TO_PDF_COPY as copy } from '../copy/word-to-pdf'
import type { ChosenDocument, WordConversionResult } from '../../../shared/types'

type WordAvailability =
  { kind: 'checking' } | { kind: 'installed' } | { kind: 'missing' } | { kind: 'failed' }

type OperationStatus =
  | { kind: 'idle' }
  | { kind: 'picking' }
  | { kind: 'converting' }
  | { kind: 'guiding' }
  | { kind: 'produced'; conversion: WordConversionResult }
  | { kind: 'guided' }
  | { kind: 'cancelled' }
  | { kind: 'failed'; message: string }

function readableError(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

function WordToPdfPanel(): React.JSX.Element {
  const [availability, setAvailability] = useState<WordAvailability>({ kind: 'checking' })
  const [source, setSource] = useState<ChosenDocument | null>(null)
  const [operation, setOperation] = useState<OperationStatus>({ kind: 'idle' })
  const [revealFailed, setRevealFailed] = useState(false)

  useEffect(() => {
    let active = true
    void window.api
      .isWordInstalled()
      .then((installed) => {
        if (active) {
          setAvailability(installed ? { kind: 'installed' } : { kind: 'missing' })
        }
      })
      .catch((error: unknown) => {
        console.error(error)
        if (active) {
          setAvailability({ kind: 'failed' })
        }
      })
    return () => {
      active = false
    }
  }, [])

  const handlePick = async (): Promise<void> => {
    setOperation({ kind: 'picking' })
    setRevealFailed(false)
    try {
      const document = await window.api.chooseWordDocument()
      if (document === null) {
        setOperation({ kind: 'cancelled' })
        return
      }
      setSource(document)
      setOperation({ kind: 'idle' })
    } catch (error) {
      console.error(error)
      setOperation({ kind: 'failed', message: copy.chooseFailed })
    }
  }

  const handleConvert = async (): Promise<void> => {
    if (source === null || availability.kind !== 'installed') {
      return
    }
    setOperation({ kind: 'converting' })
    setRevealFailed(false)
    try {
      const conversion = await window.api.convertWordDocument(source.path)
      setOperation({ kind: 'produced', conversion })
    } catch (error) {
      console.error(error)
      setOperation({ kind: 'failed', message: readableError(error, copy.conversionFailed) })
    }
  }

  const handleGuidance = async (): Promise<void> => {
    if (source === null) {
      return
    }
    setOperation({ kind: 'guiding' })
    try {
      const outcome = await window.api.guideWordConversion(source.path)
      setOperation(outcome.kind === 'guided' ? { kind: 'guided' } : { kind: 'cancelled' })
    } catch (error) {
      console.error(error)
      setOperation({ kind: 'failed', message: copy.guidanceFailed })
    }
  }

  const isBusy =
    operation.kind === 'picking' || operation.kind === 'converting' || operation.kind === 'guiding'

  return (
    <section className="xpert-section">
      <h2 className="xpert-section-title">{copy.title}</h2>

      <button className="xpert-button" type="button" onClick={handlePick} disabled={isBusy}>
        {operation.kind === 'picking' ? copy.picking : copy.chooseDocument}
      </button>

      {availability.kind === 'checking' && <p className="xpert-note">{copy.checkingWord}</p>}

      {availability.kind === 'installed' && <p className="xpert-note">{copy.wordReady}</p>}

      {availability.kind === 'missing' && (
        <div className="xpert-card">
          <div className="xpert-card-name">{copy.wordMissingTitle}</div>
          <p className="xpert-explanation">{copy.wordMissing}</p>
        </div>
      )}

      {availability.kind === 'failed' && <p className="xpert-error">{copy.wordDetectionFailed}</p>}

      {source !== null && (
        <div className="xpert-card">
          <div className="xpert-card-name">{source.name}</div>
          <p className="xpert-explanation">{copy.readOnly}</p>

          <div className="xpert-button-row">
            <button
              className="xpert-button"
              type="button"
              onClick={() => void handleConvert()}
              disabled={isBusy || availability.kind !== 'installed'}
            >
              {operation.kind === 'converting' ? copy.converting : copy.doItForMe}
            </button>
            <button
              className="xpert-button xpert-button-quiet"
              type="button"
              onClick={() => void handleGuidance()}
              disabled={isBusy}
            >
              {operation.kind === 'guiding' ? copy.openingWebsite : copy.showMeHow}
            </button>
          </div>

          {operation.kind === 'converting' && (
            <p className="xpert-note" role="status">
              {copy.converting}
            </p>
          )}

          {operation.kind === 'guiding' && (
            <p className="xpert-note" role="status">
              {copy.openingWebsite}
            </p>
          )}

          {operation.kind === 'produced' && (
            <div className="xpert-card">
              <div className="xpert-card-name">{operation.conversion.result.name}</div>
              <p className="xpert-explanation">{copy.conversionComplete}</p>
              <dl className="xpert-card-details">
                <dt>{copy.originalLabel}</dt>
                <dd>{source.name}</dd>
                <dt>{copy.pdfLabel}</dt>
                <dd>{operation.conversion.result.name}</dd>
              </dl>
              <button
                className="xpert-button"
                type="button"
                onClick={async () => {
                  setRevealFailed(false)
                  try {
                    await window.api.revealDocument(operation.conversion.result.path)
                  } catch (error) {
                    console.error(error)
                    setRevealFailed(true)
                  }
                }}
              >
                {copy.showPdf}
              </button>
              {revealFailed && <p className="xpert-error">{copy.revealFailed}</p>}
            </div>
          )}

          {operation.kind === 'guided' && (
            <div className="xpert-card">
              <p className="xpert-explanation">{copy.guidanceComplete}</p>
              <p className="xpert-explanation">{copy.stepsTitle}</p>
              <ol className="xpert-steps">
                {copy.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>
          )}

          {operation.kind === 'cancelled' && <p className="xpert-note">{copy.cancelled}</p>}
          {operation.kind === 'failed' && <p className="xpert-error">{operation.message}</p>}
        </div>
      )}
    </section>
  )
}

export default WordToPdfPanel
