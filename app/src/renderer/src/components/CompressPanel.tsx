import { useState } from 'react'
import { COMPRESSION_COPY } from '../copy/compression'
import { formatSize } from '../../../shared/format'
import {
  COMPRESSION_MODES,
  type ChosenDocument,
  type CompressionMode,
  type CompressionProgress
} from '../../../shared/types'

type PanelStatus =
  | { kind: 'idle' }
  | { kind: 'picking' }
  | { kind: 'ready'; source: ChosenDocument }
  | { kind: 'choosing'; source: ChosenDocument }
  | {
      kind: 'running'
      source: ChosenDocument
      mode: CompressionMode
      progress?: CompressionProgress
    }
  | { kind: 'guided'; source: ChosenDocument }
  | {
      kind: 'produced'
      mode: 'maximum' | 'standard'
      source: ChosenDocument
      result: ChosenDocument
      ignoredImageCount: number
    }
  | {
      kind: 'no-gain'
      mode: 'maximum' | 'standard'
      source: ChosenDocument
      attemptedSize: number
      ignoredImageCount: number
    }
  | { kind: 'failed'; source: ChosenDocument | null; message: string }

function readableError(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

/** The modes that actually do something today. The others are announced, not hidden. */
const AVAILABLE: CompressionMode[] = ['guidance', 'maximum', 'standard']

function CompressPanel(): React.JSX.Element {
  const [status, setStatus] = useState<PanelStatus>({ kind: 'idle' })
  const [explained, setExplained] = useState<CompressionMode | null>(null)
  const [note, setNote] = useState<string | null>(null)

  const handlePick = async (): Promise<void> => {
    setNote(null)
    setStatus({ kind: 'picking' })
    try {
      const source = await window.api.choosePdfDocument()
      setStatus(source === null ? { kind: 'idle' } : { kind: 'ready', source })
    } catch (error) {
      console.error(error)
      setStatus({ kind: 'failed', source: null, message: 'That document could not be read.' })
    }
  }

  const handleRun = async (source: ChosenDocument, mode: CompressionMode): Promise<void> => {
    setNote(null)
    setStatus({ kind: 'running', source, mode })
    const unsubscribeProgress =
      mode !== 'guidance'
        ? window.api.onCompressionProgress((progress) => {
            setStatus((current) =>
              current.kind === 'running' ? { ...current, progress } : current
            )
          })
        : () => undefined

    try {
      const outcome = await window.api.compressDocument(mode, source.path)

      if (outcome.kind === 'guided') {
        setStatus({ kind: 'guided', source: outcome.source })
        return
      }

      if (outcome.kind === 'cancelled') {
        // Declining the warning is a normal answer, not a failure. The modes
        // stay on screen so the user can pick another one straight away.
        setStatus({ kind: 'choosing', source })
        setNote(
          mode === 'maximum'
            ? 'Compression was cancelled. No file was changed.'
            : 'Nothing was opened, and nothing left this computer.'
        )
        return
      }

      if (outcome.kind === 'produced') {
        setStatus({
          kind: 'produced',
          mode: outcome.mode,
          source: outcome.source,
          result: outcome.result,
          ignoredImageCount: outcome.ignoredImageCount
        })
        return
      }

      setStatus({
        kind: 'no-gain',
        mode: outcome.mode,
        source: outcome.source,
        attemptedSize: outcome.attemptedSize,
        ignoredImageCount: outcome.ignoredImageCount
      })
    } catch (error) {
      console.error(error)
      setStatus({
        kind: 'failed',
        source,
        message: readableError(error, 'This document could not be compressed.')
      })
    } finally {
      unsubscribeProgress()
    }
  }

  const source = 'source' in status ? status.source : null

  return (
    <section className="xpert-section">
      <h2 className="xpert-section-title">Make a PDF smaller</h2>

      <button className="xpert-button" onClick={handlePick} disabled={status.kind === 'picking'}>
        {status.kind === 'picking' ? 'Opening…' : 'Choose a PDF to compress'}
      </button>

      {source !== null && (
        <div className="xpert-card">
          <div className="xpert-card-name">{source.name}</div>
          <dl className="xpert-card-details">
            <dt>Size now</dt>
            <dd>{formatSize(source.size)}</dd>
          </dl>

          {status.kind === 'ready' && (
            <button
              className="xpert-button"
              onClick={() => setStatus({ kind: 'choosing', source })}
            >
              Compress this document
            </button>
          )}
        </div>
      )}

      {(status.kind === 'choosing' || status.kind === 'running') && (
        <div className="xpert-modes">
          <p className="xpert-explanation">
            Three ways, from the safest to the most effective. Each one tells you what it costs.
          </p>

          {COMPRESSION_MODES.map((mode) => {
            const copy = COMPRESSION_COPY[mode]
            const available = AVAILABLE.includes(mode)
            const busy = status.kind === 'running' && status.mode === mode

            return (
              <div className="xpert-mode" key={mode}>
                <h3 className="xpert-mode-title">{copy.title}</h3>
                <p className="xpert-mode-promise">{copy.promise}</p>
                {copy.warning !== null && <p className="xpert-mode-warning">⚠ {copy.warning}</p>}

                <div className="xpert-button-row">
                  <button
                    className="xpert-button"
                    disabled={!available || status.kind === 'running'}
                    onClick={() => handleRun(status.source, mode)}
                  >
                    {busy ? 'Working…' : available ? 'Do it for me' : 'Not available yet'}
                  </button>
                  <button
                    className="xpert-button xpert-button-quiet"
                    onClick={() => setExplained(explained === mode ? null : mode)}
                  >
                    {explained === mode ? 'Hide the steps' : 'Show me how'}
                  </button>
                </div>

                {busy && status.progress !== undefined && (
                  <p className="xpert-note">
                    {copy.progress(status.progress)}
                  </p>
                )}

                {explained === mode && (
                  <ol className="xpert-steps">
                    {copy.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                )}
              </div>
            )
          })}
        </div>
      )}

      {status.kind === 'guided' && (
        <div className="xpert-card">
          <p className="xpert-explanation">
            The iLovePDF page is now open in your browser. Xpert sent nothing: you decide there
            whether to upload the document.
          </p>
          <dl className="xpert-card-details">
            <dt>Size to beat</dt>
            <dd>{formatSize(status.source.size)}</dd>
          </dl>
          <p className="xpert-note">
            When you download the compressed file, compare it with this number.
          </p>
        </div>
      )}

      {status.kind === 'produced' && (
        <div className="xpert-card">
          <p className="xpert-explanation">{COMPRESSION_COPY[status.mode].complete}</p>
          <dl className="xpert-card-details">
            <dt>Before</dt>
            <dd>{formatSize(status.source.size)}</dd>
            <dt>After</dt>
            <dd>{formatSize(status.result.size)}</dd>
            {COMPRESSION_COPY[status.mode].ignoredImagesLabel !== null && (
              <>
                <dt>{COMPRESSION_COPY[status.mode].ignoredImagesLabel}</dt>
                <dd>{status.ignoredImageCount}</dd>
              </>
            )}
          </dl>
          <p className="xpert-note">
            Saved {formatSize(status.source.size - status.result.size)}. The new PDF is in your
            Xpert folder.
          </p>
          <button
            className="xpert-button"
            onClick={async () => {
              setNote(null)
              try {
                await window.api.revealDocument(status.result.path)
              } catch (error) {
                console.error(error)
                setNote(
                  readableError(error, 'The compressed PDF could not be shown in its folder.')
                )
              }
            }}
          >
            Show compressed PDF in folder
          </button>
        </div>
      )}

      {status.kind === 'no-gain' && (
        <div className="xpert-card">
          <p className="xpert-explanation">
            The compressed version would not be smaller, so Xpert kept the original and did not
            create a new file.
          </p>
          <dl className="xpert-card-details">
            <dt>Before</dt>
            <dd>{formatSize(status.source.size)}</dd>
            <dt>Attempted result</dt>
            <dd>{formatSize(status.attemptedSize)}</dd>
            {COMPRESSION_COPY[status.mode].ignoredImagesLabel !== null && (
              <>
                <dt>{COMPRESSION_COPY[status.mode].ignoredImagesLabel}</dt>
                <dd>{status.ignoredImageCount}</dd>
              </>
            )}
          </dl>
        </div>
      )}

      {note !== null && <p className="xpert-note">{note}</p>}

      {status.kind === 'failed' && <p className="xpert-error">{status.message}</p>}
    </section>
  )
}

export default CompressPanel
