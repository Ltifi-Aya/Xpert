import { useState } from 'react'
import Versions from './components/Versions'
import CompressPanel from './components/CompressPanel'
import WordToPdfPanel from './components/WordToPdfPanel'
import TranslationPanel from './components/TranslationPanel'
import Logo from './components/Logo'
import { SHELL_COPY, SPACE_NAVIGATION, type SpaceId } from './copy/shell'
import { formatSize } from '../../shared/format'
import { MERGE_LIMITS, type ChosenDocument, type MergedDocument } from '../../shared/types'

/**
 * What a screen is currently showing. Modelling it as one value instead of
 * several booleans makes the impossible states impossible: a screen cannot be
 * showing a result and an error at the same time.
 */
type ChooseStatus =
  | { kind: 'idle' }
  | { kind: 'working' }
  | { kind: 'cancelled' }
  | { kind: 'chosen'; document: ChosenDocument }
  | { kind: 'failed'; message: string }

type MergeStatus =
  | { kind: 'idle' }
  | { kind: 'picking' }
  | { kind: 'ready'; files: ChosenDocument[] }
  | { kind: 'merging'; files: ChosenDocument[] }
  | { kind: 'done'; result: MergedDocument }
  | { kind: 'failed'; message: string }

/** Turns an unknown thrown value into something a human can act on. */
function readableError(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

function App(): React.JSX.Element {
  const [choose, setChoose] = useState<ChooseStatus>({ kind: 'idle' })
  const [merge, setMerge] = useState<MergeStatus>({ kind: 'idle' })
  const [activeSpace, setActiveSpace] = useState<SpaceId>('home')

  const handleChoose = async (): Promise<void> => {
    setChoose({ kind: 'working' })
    try {
      const document = await window.api.chooseDocument()
      setChoose(document === null ? { kind: 'cancelled' } : { kind: 'chosen', document })
    } catch (error) {
      console.error(error)
      setChoose({ kind: 'failed', message: 'This document could not be read.' })
    }
  }

  const handlePickPdfs = async (): Promise<void> => {
    setMerge({ kind: 'picking' })
    try {
      const files = await window.api.choosePdfDocuments()
      setMerge(files.length === 0 ? { kind: 'idle' } : { kind: 'ready', files })
    } catch (error) {
      console.error(error)
      setMerge({ kind: 'failed', message: readableError(error, 'Those files could not be read.') })
    }
  }

  const handleMerge = async (files: ChosenDocument[]): Promise<void> => {
    setMerge({ kind: 'merging', files })
    try {
      const result = await window.api.mergePdfDocuments(files.map((file) => file.path))
      setMerge({ kind: 'done', result })
    } catch (error) {
      console.error(error)
      setMerge({ kind: 'failed', message: readableError(error, 'The files could not be merged.') })
    }
  }

  const mergeFiles = merge.kind === 'ready' || merge.kind === 'merging' ? merge.files : []
  const canMerge = mergeFiles.length >= MERGE_LIMITS.minFiles

  return (
    <div className="app-shell">
      <header className="app-header">
        <Logo />
        <nav className="main-nav" aria-label={SHELL_COPY.navigationLabel}>
          {SPACE_NAVIGATION.map((space) => (
            <button
              key={space.id}
              type="button"
              aria-current={activeSpace === space.id ? 'page' : undefined}
              onClick={() => setActiveSpace(space.id)}
            >
              {space.label}
            </button>
          ))}
          <button className="help-button" type="button" onClick={() => setActiveSpace('help')}>
            {SHELL_COPY.helpButton}
          </button>
        </nav>
      </header>

      <main className="screen">
        {activeSpace === 'home' && (
          <section className="welcome-panel">
            <div className="screen-heading">
              <h1>{SHELL_COPY.welcomeTitle}</h1>
              <p>{SHELL_COPY.welcomeDescription}</p>
            </div>
          </section>
        )}

        {activeSpace === 'documents' && (
          <div className="xpert">
            <header className="screen-heading">
              <h1>{SHELL_COPY.documentsTitle}</h1>
              <p>{SHELL_COPY.documentsDescription}</p>
            </header>

            <section className="xpert-section">
              <h2 className="xpert-section-title">Look at a document</h2>

              <button
                className="xpert-button"
                onClick={handleChoose}
                disabled={choose.kind === 'working'}
              >
                {choose.kind === 'working' ? 'Opening…' : 'Choose a document'}
              </button>

              {choose.kind === 'chosen' && (
                <div className="xpert-card">
                  <div className="xpert-card-name">{choose.document.name}</div>
                  <dl className="xpert-card-details">
                    <dt>Size</dt>
                    <dd>{formatSize(choose.document.size)}</dd>
                    <dt>Location</dt>
                    <dd className="xpert-card-path">{choose.document.path}</dd>
                  </dl>
                  <p className="xpert-explanation">
                    This document stays on your computer. Nothing has been sent anywhere.
                  </p>
                </div>
              )}

              {choose.kind === 'cancelled' && (
                <p className="xpert-note">No document chosen. Nothing happened.</p>
              )}

              {choose.kind === 'failed' && <p className="xpert-error">{choose.message}</p>}
            </section>

            <section className="xpert-section">
              <h2 className="xpert-section-title">Merge several PDF files into one</h2>

              <button
                className="xpert-button"
                onClick={handlePickPdfs}
                disabled={merge.kind === 'picking' || merge.kind === 'merging'}
              >
                {merge.kind === 'picking' ? 'Opening…' : 'Choose PDF files'}
              </button>

              {mergeFiles.length > 0 && (
                <div className="xpert-card">
                  <ol className="xpert-file-list">
                    {mergeFiles.map((file) => (
                      <li key={file.path}>
                        <span className="xpert-file-name">{file.name}</span>
                        <span className="xpert-file-size">{formatSize(file.size)}</span>
                      </li>
                    ))}
                  </ol>

                  <p className="xpert-explanation">
                    They will be merged in this order, into a new file. The originals are not
                    changed.
                  </p>

                  {!canMerge && (
                    <p className="xpert-note">
                      Choose at least {MERGE_LIMITS.minFiles} files to merge them.
                    </p>
                  )}

                  <button
                    className="xpert-button"
                    onClick={() => handleMerge(mergeFiles)}
                    disabled={!canMerge || merge.kind === 'merging'}
                  >
                    {merge.kind === 'merging' ? 'Merging…' : 'Do it for me'}
                  </button>
                </div>
              )}

              {merge.kind === 'done' && (
                <div className="xpert-card">
                  <div className="xpert-card-name">{merge.result.name}</div>
                  <dl className="xpert-card-details">
                    <dt>Pages</dt>
                    <dd>{merge.result.pageCount}</dd>
                    <dt>Size</dt>
                    <dd>{formatSize(merge.result.size)}</dd>
                  </dl>

                  <p className="xpert-explanation">
                    Xpert merged {merge.result.sourceCount} files into one document of{' '}
                    {merge.result.pageCount} pages, and saved it in your Xpert folder. Nothing left
                    this computer.
                  </p>

                  <div className="xpert-button-row">
                    <button
                      className="xpert-button"
                      onClick={() => window.api.openDocument(merge.result.path)}
                    >
                      Open the document
                    </button>
                    <button
                      className="xpert-button xpert-button-quiet"
                      onClick={() => window.api.revealDocument(merge.result.path)}
                    >
                      Show me where it is
                    </button>
                  </div>
                </div>
              )}

              {merge.kind === 'failed' && <p className="xpert-error">{merge.message}</p>}
            </section>

            <WordToPdfPanel />

            <CompressPanel />

            <TranslationPanel />

            <Versions></Versions>
          </div>
        )}

        {activeSpace !== 'home' && activeSpace !== 'documents' && (
          <section className="coming-soon">
            <h1>{SHELL_COPY.comingSoonTitle}</h1>
            <p>
              {activeSpace === 'help'
                ? SHELL_COPY.helpDescription
                : SHELL_COPY.comingSoonDescription}
            </p>
          </section>
        )}
      </main>
    </div>
  )
}

export default App
