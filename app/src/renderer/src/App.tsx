import { useCallback, useEffect, useState } from 'react'
import AssistantPanel from './components/AssistantPanel'
import CompressPanel from './components/CompressPanel'
import GuidesPanel from './components/GuidesPanel'
import HelpPanel from './components/HelpPanel'
import HomePage from './components/HomePage'
import Logo from './components/Logo'
import MeetingsPanel from './components/MeetingsPanel'
import TimezonesPanel from './components/TimezonesPanel'
import SecurityPanel from './components/SecurityPanel'
import TranslationPanel from './components/TranslationPanel'
import WordToPdfPanel from './components/WordToPdfPanel'
import Onboarding from './components/Onboarding'
import SettingsPanel from './components/SettingsPanel'
import FeedbackWidget from './components/FeedbackWidget'
import { formatSize } from '../../shared/format'
import type { FeedbackScreen } from '../../shared/feedback'
import type { UserPreferences } from '../../shared/preferences'
import { MERGE_LIMITS, type ChosenDocument, type MergedDocument } from '../../shared/types'
import { DOCUMENTS_COPY, DOCUMENT_TOOLS, type DocumentToolId } from './copy/documents'
import { COMING_SOON_COPY } from './copy/coming-soon'
import { SHELL_COPY, SPACE_NAVIGATION, type SpaceId } from './copy/shell'
import type { AssistantActionId } from './copy/assistant'

type MergeStatus =
  | { kind: 'idle' }
  | { kind: 'picking' }
  | { kind: 'ready'; files: ChosenDocument[] }
  | { kind: 'merging'; files: ChosenDocument[] }
  | { kind: 'done'; result: MergedDocument }
  | { kind: 'failed'; message: string }

type PreferencesStatus =
  | { kind: 'loading' }
  | { kind: 'ready'; preferences: UserPreferences; version: string }
  | { kind: 'failed'; message: string }

function readableError(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

function App(): React.JSX.Element {
  const [merge, setMerge] = useState<MergeStatus>({ kind: 'idle' })
  const [activeSpace, setActiveSpace] = useState<SpaceId>('home')
  const [activeTool, setActiveTool] = useState<DocumentToolId>('compress')
  const [showMergeSteps, setShowMergeSteps] = useState(false)
  const [outputError, setOutputError] = useState<string | null>(null)
  const [meetingReminder, setMeetingReminder] = useState<{ url: string; key: number } | null>(null)
  const [preferencesStatus, setPreferencesStatus] = useState<PreferencesStatus>({
    kind: 'loading'
  })
  const [onboardingActive, setOnboardingActive] = useState(false)
  const [onboardingReturnSpace, setOnboardingReturnSpace] = useState<SpaceId>('home')

  const loadPreferences = useCallback(async (): Promise<void> => {
    try {
      const { preferences, version } = await window.api.getUserPreferences()
      setPreferencesStatus({ kind: 'ready', preferences, version })
      if (!preferences.onboardingComplete) {
        setOnboardingReturnSpace('home')
        setOnboardingActive(true)
      }
    } catch (error) {
      console.error(error)
      setPreferencesStatus({
        kind: 'failed',
        message: readableError(
          error,
          'Xpert n’a pas pu lire vos réglages locaux. Vérifiez les permissions du dossier de l’application.'
        )
      })
    }
  }, [])

  useEffect(() => {
    let active = true
    void window.api
      .getUserPreferences()
      .then(({ preferences, version }) => {
        if (!active) {
          return
        }
        setPreferencesStatus({ kind: 'ready', preferences, version })
        if (!preferences.onboardingComplete) {
          setOnboardingReturnSpace('home')
          setOnboardingActive(true)
        }
      })
      .catch((error: unknown) => {
        if (!active) {
          return
        }
        console.error(error)
        setPreferencesStatus({
          kind: 'failed',
          message: readableError(
            error,
            'Xpert n’a pas pu lire vos réglages locaux. Vérifiez les permissions du dossier de l’application.'
          )
        })
      })
    const unsubscribe = window.api.onMeetingReminder((url) => {
      setMeetingReminder((current) => ({ url, key: (current?.key ?? 0) + 1 }))
      setActiveSpace('meetings')
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (preferencesStatus.kind === 'ready') {
      document.documentElement.dataset.textSize = preferencesStatus.preferences.textSize
    }
  }, [preferencesStatus])

  const savePreferences = async (preferences: UserPreferences): Promise<void> => {
    const savedPreferences = await window.api.saveUserPreferences(preferences)
    setPreferencesStatus((current) =>
      current.kind === 'ready' ? { ...current, preferences: savedPreferences } : current
    )
  }

  const completeOnboarding = async (preferences: UserPreferences): Promise<void> => {
    await savePreferences(preferences)
    setOnboardingActive(false)
    setActiveSpace(onboardingReturnSpace)
  }

  const handlePickPdfs = async (): Promise<void> => {
    setOutputError(null)
    setMerge({ kind: 'picking' })
    try {
      const files = await window.api.choosePdfDocuments()
      setMerge(files.length === 0 ? { kind: 'idle' } : { kind: 'ready', files })
    } catch (error) {
      console.error(error)
      setMerge({
        kind: 'failed',
        message: readableError(error, DOCUMENTS_COPY.merge.chooseFailed)
      })
    }
  }

  const handleMerge = async (files: ChosenDocument[]): Promise<void> => {
    setOutputError(null)
    setMerge({ kind: 'merging', files })
    try {
      const result = await window.api.mergePdfDocuments(files.map((file) => file.path))
      setMerge({ kind: 'done', result })
    } catch (error) {
      console.error(error)
      setMerge({ kind: 'failed', message: readableError(error, DOCUMENTS_COPY.merge.mergeFailed) })
    }
  }

  const showMergedFile = async (action: 'open' | 'reveal', path: string): Promise<void> => {
    setOutputError(null)
    try {
      if (action === 'open') {
        await window.api.openDocument(path)
      } else {
        await window.api.revealDocument(path)
      }
    } catch (error) {
      console.error(error)
      setOutputError(
        action === 'open' ? DOCUMENTS_COPY.merge.openFailed : DOCUMENTS_COPY.merge.revealFailed
      )
    }
  }

  const openAssistantAction = (action: AssistantActionId): void => {
    if (action === 'guides') {
      setActiveSpace('guides')
      return
    }
    setActiveTool(action)
    setActiveSpace('documents')
  }

  const mergeFiles = merge.kind === 'ready' || merge.kind === 'merging' ? merge.files : []
  const canMerge = mergeFiles.length >= MERGE_LIMITS.minFiles
  const feedbackScreen: FeedbackScreen =
    preferencesStatus.kind === 'loading' || onboardingActive
      ? 'onboarding'
      : preferencesStatus.kind === 'failed'
        ? 'settings'
        : activeSpace

  if (preferencesStatus.kind === 'loading') {
    return (
      <div className="app-shell">
        <main className="screen">
          <p role="status">Chargement de Xpert…</p>
        </main>
        <FeedbackWidget screen={feedbackScreen} />
      </div>
    )
  }

  if (preferencesStatus.kind === 'failed') {
    return (
      <div className="app-shell">
        <main className="screen">
          <section className="workspace-card" aria-labelledby="preferences-error-title">
            <h1 id="preferences-error-title">Réglages indisponibles</h1>
            <p className="workspace-error" role="alert">
              {preferencesStatus.message}
            </p>
            <button type="button" className="xpert-button" onClick={() => void loadPreferences()}>
              Réessayer
            </button>
          </section>
        </main>
        <FeedbackWidget screen={feedbackScreen} />
      </div>
    )
  }

  if (onboardingActive) {
    return (
      <div className="app-shell">
        <main className="screen">
          <Onboarding
            initialPreferences={preferencesStatus.preferences}
            onComplete={completeOnboarding}
          />
        </main>
        <FeedbackWidget screen={feedbackScreen} />
      </div>
    )
  }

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
        <HelpPanel active={activeSpace === 'help'} />
        {activeSpace === 'home' && (
          <HomePage
            onNavigate={setActiveSpace}
            firstName={preferencesStatus.preferences.firstName}
          />
        )}
        {activeSpace === 'settings' && (
          <SettingsPanel
            preferences={preferencesStatus.preferences}
            onSave={savePreferences}
            onReview={() => {
              setOnboardingReturnSpace('settings')
              setOnboardingActive(true)
            }}
          />
        )}
        {activeSpace === 'meetings' && (
          <MeetingsPanel
            reminderLink={meetingReminder?.url ?? null}
            reminderCheckKey={meetingReminder?.key ?? 0}
          />
        )}
        {activeSpace === 'timezones' && <TimezonesPanel />}
        {activeSpace === 'guides' && <GuidesPanel />}
        {activeSpace === 'assistant' && <AssistantPanel onOpenAction={openAssistantAction} />}
        {activeSpace === 'security' && <SecurityPanel />}

        <div hidden={activeSpace !== 'documents'}>
          <section className="documents-page">
            <header className="screen-heading">
              <h1>{DOCUMENTS_COPY.pageTitle}</h1>
              <p>{DOCUMENTS_COPY.pageDescription}</p>
            </header>

            <div className="document-workspace">
              <nav className="tool-list" aria-label={DOCUMENTS_COPY.toolsLabel}>
                {DOCUMENT_TOOLS.map((tool) => (
                  <button
                    className="tool-list-button"
                    key={tool.id}
                    type="button"
                    aria-pressed={activeTool === tool.id}
                    onClick={() => setActiveTool(tool.id)}
                  >
                    <span className="tool-list-title">{tool.title}</span>
                    <span className="tool-list-description">{tool.description}</span>
                  </button>
                ))}
              </nav>

              <div className="tool-panels">
                <section className="tool-panel" hidden={activeTool !== 'merge'}>
                  <h2 className="xpert-section-title">{DOCUMENTS_COPY.merge.title}</h2>
                  <button
                    className="xpert-button"
                    type="button"
                    onClick={() => void handlePickPdfs()}
                    disabled={merge.kind === 'picking' || merge.kind === 'merging'}
                  >
                    {merge.kind === 'picking'
                      ? DOCUMENTS_COPY.merge.opening
                      : DOCUMENTS_COPY.merge.chooseFiles}
                  </button>

                  <button
                    className="xpert-button xpert-button-quiet"
                    type="button"
                    aria-expanded={showMergeSteps}
                    onClick={() => setShowMergeSteps((shown) => !shown)}
                  >
                    {showMergeSteps
                      ? DOCUMENTS_COPY.merge.hideSteps
                      : DOCUMENTS_COPY.merge.showMeHow}
                  </button>

                  {showMergeSteps && (
                    <ol className="xpert-steps">
                      {DOCUMENTS_COPY.merge.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  )}

                  {mergeFiles.length > 0 && (
                    <div className="xpert-card">
                      <ol className="xpert-file-list" aria-label={DOCUMENTS_COPY.merge.filesLabel}>
                        {mergeFiles.map((file) => (
                          <li key={file.path}>
                            <span className="xpert-file-name">{file.name}</span>
                            <span className="xpert-file-size">{formatSize(file.size)}</span>
                          </li>
                        ))}
                      </ol>

                      <p className="xpert-explanation">{DOCUMENTS_COPY.merge.filesDescription}</p>

                      {!canMerge && (
                        <p className="xpert-note">
                          {DOCUMENTS_COPY.merge.minFiles(MERGE_LIMITS.minFiles)}
                        </p>
                      )}

                      {merge.kind === 'merging' && (
                        <div className="merge-progress">
                          <p role="status">{DOCUMENTS_COPY.merge.progress}</p>
                          <progress aria-label={DOCUMENTS_COPY.merge.progress} />
                        </div>
                      )}

                      <button
                        className="xpert-button"
                        type="button"
                        onClick={() => void handleMerge(mergeFiles)}
                        disabled={!canMerge || merge.kind === 'merging'}
                      >
                        {merge.kind === 'merging'
                          ? DOCUMENTS_COPY.merge.merging
                          : DOCUMENTS_COPY.merge.doItForMe}
                      </button>
                    </div>
                  )}

                  {merge.kind === 'done' && (
                    <div className="xpert-card">
                      <div className="xpert-card-name">{merge.result.name}</div>
                      <dl className="xpert-card-details">
                        <dt>{DOCUMENTS_COPY.merge.pageCount}</dt>
                        <dd>{merge.result.pageCount}</dd>
                        <dt>{DOCUMENTS_COPY.merge.size}</dt>
                        <dd>{formatSize(merge.result.size)}</dd>
                      </dl>
                      <p className="xpert-explanation">
                        {DOCUMENTS_COPY.merge.result(
                          merge.result.sourceCount,
                          merge.result.pageCount
                        )}
                      </p>
                      <div className="xpert-button-row">
                        <button
                          className="xpert-button"
                          type="button"
                          onClick={() => void showMergedFile('open', merge.result.path)}
                        >
                          {DOCUMENTS_COPY.merge.openResult}
                        </button>
                        <button
                          className="xpert-button xpert-button-quiet"
                          type="button"
                          onClick={() => void showMergedFile('reveal', merge.result.path)}
                        >
                          {DOCUMENTS_COPY.merge.showLocation}
                        </button>
                      </div>
                    </div>
                  )}

                  {merge.kind === 'failed' && <p className="xpert-error">{merge.message}</p>}
                  {outputError !== null && <p className="xpert-error">{outputError}</p>}
                </section>

                <div className="tool-panel" hidden={activeTool !== 'compress'}>
                  <CompressPanel />
                </div>

                <div className="tool-panel" hidden={activeTool !== 'word'}>
                  <WordToPdfPanel />
                </div>

                <div className="tool-panel" hidden={activeTool !== 'translate'}>
                  <TranslationPanel />
                </div>
              </div>
            </div>
          </section>
        </div>

        {activeSpace === 'computer' && (
          <section className="coming-soon" data-space={activeSpace}>
            <h1>{COMING_SOON_COPY.pageTitle}</h1>
            <h2>{COMING_SOON_COPY.spaces[activeSpace].title}</h2>
            <p>{COMING_SOON_COPY.spaces[activeSpace].description}</p>
          </section>
        )}
      </main>
      <FeedbackWidget screen={feedbackScreen} />
    </div>
  )
}

export default App
