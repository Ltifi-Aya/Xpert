import { useEffect, useState } from 'react'
import { formatDiskSpace } from '../../../shared/format'
import { ACCENTED_CHARACTERS, FRENCH_LAYOUT_TIP, USEFUL_SHORTCUTS } from '../../../shared/types'
import type {
  ComputerDiskUsage,
  ComputerErrorCode,
  ComputerKeyboardLayout,
  ComputerResult
} from '../../../shared/types'
import { COMPUTER_COPY } from '../copy/computer'

type Feedback = { kind: 'success' | 'error'; message: string }

const KEYBOARD_LAYOUT_NAMES: Readonly<Record<string, string>> = {
  ...COMPUTER_COPY.keyboard.layoutNames
}

function errorMessage(code: ComputerErrorCode): string {
  return COMPUTER_COPY.errors[code]
}

function failedRequest<T>(error: unknown): ComputerResult<T> {
  console.error(error)
  return { ok: false, error: 'system' }
}

function FeedbackMessage({ feedback }: { feedback: Feedback | null }): React.JSX.Element | null {
  if (!feedback) {
    return null
  }
  return (
    <p
      className={feedback.kind === 'error' ? 'xpert-error' : 'xpert-feedback'}
      role={feedback.kind === 'error' ? 'alert' : 'status'}
    >
      {feedback.message}
    </p>
  )
}

function ComputerPanel(): React.JSX.Element {
  const [keyboardLayouts, setKeyboardLayouts] = useState<ComputerKeyboardLayout[] | null>(null)
  const [diskUsage, setDiskUsage] = useState<ComputerDiskUsage[] | null>(null)
  const [keyboardError, setKeyboardError] = useState<string | null>(null)
  const [diskError, setDiskError] = useState<string | null>(null)
  const [keyboardLoading, setKeyboardLoading] = useState(true)
  const [diskLoading, setDiskLoading] = useState(true)
  const [keyboardBusy, setKeyboardBusy] = useState(false)
  const [storageBusy, setStorageBusy] = useState(false)
  const [keyboardFeedback, setKeyboardFeedback] = useState<Feedback | null>(null)
  const [storageFeedback, setStorageFeedback] = useState<Feedback | null>(null)
  const [accentFeedback, setAccentFeedback] = useState<Feedback | null>(null)
  const [shortcutFeedback, setShortcutFeedback] = useState<Feedback | null>(null)
  const [showKeyboardSteps, setShowKeyboardSteps] = useState(false)
  const [showDiskSteps, setShowDiskSteps] = useState(false)
  const [activeAccent, setActiveAccent] = useState<string | null>(null)
  const [activeShortcut, setActiveShortcut] = useState<string | null>(null)
  const [refreshVersion, setRefreshVersion] = useState(0)

  const refreshSystem = (): void => {
    setKeyboardLoading(true)
    setDiskLoading(true)
    setRefreshVersion((version) => version + 1)
  }

  useEffect(() => {
    let active = true

    void Promise.all([
      window.api
        .getComputerKeyboards()
        .catch((error: unknown) => failedRequest<ComputerKeyboardLayout[]>(error)),
      window.api
        .getComputerDiskUsage()
        .catch((error: unknown) => failedRequest<ComputerDiskUsage[]>(error))
    ]).then(([keyboardResult, diskResult]) => {
      if (!active) {
        return
      }

      setKeyboardLayouts(keyboardResult.ok ? keyboardResult.value : null)
      setKeyboardError(keyboardResult.ok ? null : errorMessage(keyboardResult.error))
      setDiskUsage(diskResult.ok ? diskResult.value : null)
      setDiskError(diskResult.ok ? null : errorMessage(diskResult.error))
      setKeyboardLoading(false)
      setDiskLoading(false)
    })

    return () => {
      active = false
    }
  }, [refreshVersion])

  const frenchKeyboardAvailable =
    keyboardLayouts?.some((layout) => layout.inputMethodTip === FRENCH_LAYOUT_TIP) ?? false

  const handleAddFrenchKeyboard = async (): Promise<void> => {
    setKeyboardBusy(true)
    setKeyboardFeedback(null)
    try {
      const result = await window.api.addFrenchKeyboard()
      if (!result.ok) {
        setKeyboardFeedback({ kind: 'error', message: errorMessage(result.error) })
      } else if (result.value === 'added') {
        setKeyboardFeedback({ kind: 'success', message: COMPUTER_COPY.keyboard.added })
        refreshSystem()
      } else if (result.value === 'already-available') {
        setKeyboardFeedback({ kind: 'success', message: COMPUTER_COPY.keyboard.available })
        refreshSystem()
      } else {
        setKeyboardFeedback({ kind: 'success', message: COMPUTER_COPY.keyboard.cancelled })
      }
    } catch (error) {
      console.error(error)
      setKeyboardFeedback({ kind: 'error', message: COMPUTER_COPY.errors.unexpected })
    } finally {
      setKeyboardBusy(false)
    }
  }

  const handleCopyAccent = async (
    id: (typeof ACCENTED_CHARACTERS)[number]['id']
  ): Promise<void> => {
    setAccentFeedback(null)
    try {
      const result = await window.api.copyAccentCharacter(id)
      setAccentFeedback(
        result.ok
          ? { kind: 'success', message: COMPUTER_COPY.accents.copied }
          : { kind: 'error', message: errorMessage(result.error) }
      )
    } catch (error) {
      console.error(error)
      setAccentFeedback({ kind: 'error', message: COMPUTER_COPY.errors.unexpected })
    }
  }

  const handleOpenStorage = async (): Promise<void> => {
    setStorageBusy(true)
    setStorageFeedback(null)
    try {
      const result = await window.api.openStorageSettings()
      setStorageFeedback(
        result.ok
          ? { kind: 'success', message: COMPUTER_COPY.disk.storageOpened }
          : { kind: 'error', message: errorMessage(result.error) }
      )
    } catch (error) {
      console.error(error)
      setStorageFeedback({ kind: 'error', message: COMPUTER_COPY.errors.unexpected })
    } finally {
      setStorageBusy(false)
    }
  }

  const handleCopyShortcut = async (id: (typeof USEFUL_SHORTCUTS)[number]['id']): Promise<void> => {
    setShortcutFeedback(null)
    try {
      const result = await window.api.copyUsefulShortcut(id)
      setShortcutFeedback(
        result.ok
          ? { kind: 'success', message: COMPUTER_COPY.shortcuts.copied }
          : { kind: 'error', message: errorMessage(result.error) }
      )
    } catch (error) {
      console.error(error)
      setShortcutFeedback({ kind: 'error', message: COMPUTER_COPY.errors.unexpected })
    }
  }

  return (
    <section className="computer-page">
      <header className="screen-heading">
        <h1>{COMPUTER_COPY.pageTitle}</h1>
        <p>{COMPUTER_COPY.pageDescription}</p>
      </header>

      <div className="computer-refresh-row">
        <button
          className="xpert-button xpert-button-quiet"
          type="button"
          onClick={refreshSystem}
          disabled={keyboardLoading || diskLoading}
        >
          {COMPUTER_COPY.refresh}
        </button>
      </div>

      <section className="computer-section" aria-labelledby="computer-accents-title">
        <h2 id="computer-accents-title">{COMPUTER_COPY.accents.title}</h2>
        <p className="computer-section-description">{COMPUTER_COPY.accents.description}</p>
        <div className="accent-grid">
          {ACCENTED_CHARACTERS.map((item) => (
            <article className="accent-card" key={item.id}>
              <span
                className="accent-character"
                role="img"
                aria-label={COMPUTER_COPY.accents.characterLabel(item.character)}
              >
                {item.character}
              </span>
              <span className="accent-code">Alt + {item.altCode}</span>
              <div className="xpert-button-row">
                <button
                  className="xpert-button"
                  type="button"
                  onClick={() => void handleCopyAccent(item.id)}
                >
                  {COMPUTER_COPY.doItForMe}
                </button>
                <button
                  className="xpert-button xpert-button-quiet"
                  type="button"
                  aria-expanded={activeAccent === item.id}
                  onClick={() =>
                    setActiveAccent((current) => (current === item.id ? null : item.id))
                  }
                >
                  {activeAccent === item.id ? COMPUTER_COPY.hideSteps : COMPUTER_COPY.showMeHow}
                </button>
              </div>
              {activeAccent === item.id && (
                <p className="computer-guide">
                  {COMPUTER_COPY.accents.guide(item.character, item.altCode)}{' '}
                  {COMPUTER_COPY.accents.keypadNote}
                </p>
              )}
            </article>
          ))}
        </div>
        <FeedbackMessage feedback={accentFeedback} />
      </section>

      <section className="computer-section" aria-labelledby="computer-keyboard-title">
        <h2 id="computer-keyboard-title">{COMPUTER_COPY.keyboard.title}</h2>
        <p className="computer-section-description">{COMPUTER_COPY.keyboard.description}</p>
        <div className="computer-card">
          {keyboardLoading ? (
            <p role="status">{COMPUTER_COPY.loading}</p>
          ) : keyboardError ? (
            <p className="xpert-error" role="alert">
              {keyboardError}
            </p>
          ) : keyboardLayouts?.length ? (
            <ul className="computer-keyboard-list" aria-label={COMPUTER_COPY.keyboard.listLabel}>
              {keyboardLayouts.map((layout) => (
                <li key={`${layout.languageTag}-${layout.inputMethodTip}`}>
                  {KEYBOARD_LAYOUT_NAMES[layout.inputMethodTip] ??
                    COMPUTER_COPY.keyboard.unknownLayout(layout.languageTag, layout.inputMethodTip)}
                </li>
              ))}
            </ul>
          ) : (
            <p>{COMPUTER_COPY.keyboard.empty}</p>
          )}

          <div className="xpert-button-row">
            <button
              className="xpert-button"
              type="button"
              onClick={() => void handleAddFrenchKeyboard()}
              disabled={
                keyboardBusy ||
                keyboardLoading ||
                keyboardLayouts === null ||
                frenchKeyboardAvailable
              }
            >
              {frenchKeyboardAvailable
                ? COMPUTER_COPY.keyboard.readyLabel
                : COMPUTER_COPY.doItForMe}
            </button>
            <button
              className="xpert-button xpert-button-quiet"
              type="button"
              aria-expanded={showKeyboardSteps}
              onClick={() => setShowKeyboardSteps((shown) => !shown)}
            >
              {showKeyboardSteps ? COMPUTER_COPY.hideSteps : COMPUTER_COPY.showMeHow}
            </button>
          </div>

          {frenchKeyboardAvailable && (
            <p className="xpert-feedback" role="status">
              {COMPUTER_COPY.keyboard.available}
            </p>
          )}
          {keyboardBusy && <p role="status">{COMPUTER_COPY.loading}</p>}
          <FeedbackMessage feedback={keyboardFeedback} />
          {showKeyboardSteps && (
            <ol className="xpert-steps">
              {COMPUTER_COPY.keyboard.guide.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          )}
        </div>
      </section>

      <section className="computer-section" aria-labelledby="computer-disk-title">
        <h2 id="computer-disk-title">{COMPUTER_COPY.disk.title}</h2>
        <p className="computer-section-description">{COMPUTER_COPY.disk.description}</p>
        {diskLoading ? (
          <p role="status">{COMPUTER_COPY.disk.loading}</p>
        ) : diskError ? (
          <p className="xpert-error" role="alert">
            {diskError}
          </p>
        ) : diskUsage?.length ? (
          <div className="computer-disk-grid">
            {diskUsage.map((disk) => {
              const usedBytes = disk.sizeBytes - disk.freeBytes
              const usedPercent = Math.round((usedBytes / disk.sizeBytes) * 100)
              const isNearlyFull = usedPercent >= 90
              return (
                <article className="computer-card" key={disk.drive}>
                  <div className="computer-disk-heading">
                    <h3>{COMPUTER_COPY.disk.driveLabel(disk.drive)}</h3>
                    <span className={isNearlyFull ? 'computer-disk-warning' : 'computer-disk-ok'}>
                      {isNearlyFull ? COMPUTER_COPY.disk.full : COMPUTER_COPY.disk.healthy}
                    </span>
                  </div>
                  <progress
                    aria-label={COMPUTER_COPY.disk.usageLabel(disk.drive)}
                    className={
                      isNearlyFull
                        ? 'computer-progress computer-progress-warning'
                        : 'computer-progress'
                    }
                    max={100}
                    value={usedPercent}
                  />
                  <p className="computer-disk-details">
                    {COMPUTER_COPY.disk.used} : {formatDiskSpace(usedBytes)} /{' '}
                    {formatDiskSpace(disk.sizeBytes)}
                    <span>
                      {COMPUTER_COPY.disk.free} : {formatDiskSpace(disk.freeBytes)}
                    </span>
                  </p>
                </article>
              )
            })}
          </div>
        ) : (
          <p>{COMPUTER_COPY.disk.noDrives}</p>
        )}

        <div className="xpert-button-row">
          <button
            className="xpert-button"
            type="button"
            onClick={() => void handleOpenStorage()}
            disabled={storageBusy}
          >
            {storageBusy ? COMPUTER_COPY.disk.loading : COMPUTER_COPY.doItForMe}
          </button>
          <button
            className="xpert-button xpert-button-quiet"
            type="button"
            aria-expanded={showDiskSteps}
            onClick={() => setShowDiskSteps((shown) => !shown)}
          >
            {showDiskSteps ? COMPUTER_COPY.hideSteps : COMPUTER_COPY.showMeHow}
          </button>
        </div>
        <FeedbackMessage feedback={storageFeedback} />
        {showDiskSteps && (
          <ol className="xpert-steps">
            {COMPUTER_COPY.disk.guide.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        )}
      </section>

      <section className="computer-section" aria-labelledby="computer-shortcuts-title">
        <h2 id="computer-shortcuts-title">{COMPUTER_COPY.shortcuts.title}</h2>
        <p className="computer-section-description">{COMPUTER_COPY.shortcuts.description}</p>
        <div className="shortcut-grid">
          {USEFUL_SHORTCUTS.map((shortcut) => {
            const copy = COMPUTER_COPY.shortcuts.items[shortcut.id]
            return (
              <article className="computer-card shortcut-card" key={shortcut.id}>
                <h3>{copy.title}</h3>
                <kbd>{shortcut.keys}</kbd>
                <p>{copy.explanation}</p>
                <div className="xpert-button-row">
                  <button
                    className="xpert-button"
                    type="button"
                    onClick={() => void handleCopyShortcut(shortcut.id)}
                  >
                    {COMPUTER_COPY.doItForMe}
                  </button>
                  <button
                    className="xpert-button xpert-button-quiet"
                    type="button"
                    aria-expanded={activeShortcut === shortcut.id}
                    onClick={() =>
                      setActiveShortcut((current) => (current === shortcut.id ? null : shortcut.id))
                    }
                  >
                    {activeShortcut === shortcut.id
                      ? COMPUTER_COPY.hideSteps
                      : COMPUTER_COPY.showMeHow}
                  </button>
                </div>
                {activeShortcut === shortcut.id && <p className="computer-guide">{copy.steps}</p>}
              </article>
            )
          })}
        </div>
        <FeedbackMessage feedback={shortcutFeedback} />
      </section>
    </section>
  )
}

export default ComputerPanel
