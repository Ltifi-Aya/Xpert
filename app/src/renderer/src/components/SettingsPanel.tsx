import { useState } from 'react'
import type { TextSize, UserPreferences } from '../../../shared/preferences'
import { SETTINGS_COPY } from '../copy/settings'

interface SettingsPanelProps {
  preferences: UserPreferences
  onSave: (preferences: UserPreferences) => Promise<void>
  onReview: () => void
}

function SettingsPanel({ preferences, onSave, onReview }: SettingsPanelProps): React.JSX.Element {
  const [firstName, setFirstName] = useState(preferences.firstName)
  const [textSize, setTextSize] = useState<TextSize>(preferences.textSize)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async (): Promise<boolean> => {
    setSaving(true)
    setSaved(false)
    setError(null)
    try {
      await onSave({ firstName, textSize, onboardingComplete: preferences.onboardingComplete })
      setSaved(true)
      return true
    } catch (saveError) {
      console.error(saveError)
      setError(
        saveError instanceof Error && saveError.message
          ? saveError.message
          : SETTINGS_COPY.saveError
      )
      return false
    } finally {
      setSaving(false)
    }
  }

  const review = async (): Promise<void> => {
    if (await save()) {
      onReview()
    }
  }

  return (
    <section className="settings-page workspace-page" aria-labelledby="settings-title">
      <header className="screen-heading">
        <h1 id="settings-title">{SETTINGS_COPY.title}</h1>
        <p>{SETTINGS_COPY.description}</p>
      </header>

      <div className="workspace-card settings-card">
        <label htmlFor="settings-first-name">{SETTINGS_COPY.nameLabel}</label>
        <input
          id="settings-first-name"
          autoComplete="given-name"
          maxLength={60}
          value={firstName}
          onChange={(event) => setFirstName(event.target.value)}
        />
        <fieldset>
          <legend>{SETTINGS_COPY.textSizeLabel}</legend>
          {SETTINGS_COPY.textSizes.map((option) => (
            <label className="settings-radio" key={option.value}>
              <input
                type="radio"
                name="settings-text-size"
                value={option.value}
                checked={textSize === option.value}
                onChange={() => setTextSize(option.value)}
              />
              {option.label}
            </label>
          ))}
        </fieldset>
        <div className="workspace-actions">
          <button
            type="button"
            className="xpert-button"
            onClick={() => void save()}
            disabled={saving}
          >
            {saving ? 'Enregistrement…' : SETTINGS_COPY.save}
          </button>
          <button
            type="button"
            className="xpert-button xpert-button-quiet"
            onClick={() => void review()}
            disabled={saving}
          >
            {SETTINGS_COPY.replay}
          </button>
          <button
            type="button"
            className="xpert-button xpert-button-quiet"
            aria-expanded={showHelp}
            onClick={() => setShowHelp((current) => !current)}
          >
            {SETTINGS_COPY.helpButton}
          </button>
        </div>
        {saved && (
          <p className="workspace-status" role="status">
            {SETTINGS_COPY.saved}
          </p>
        )}
        {error !== null && (
          <p className="workspace-error" role="alert">
            {error}
          </p>
        )}
        {showHelp && <p className="workspace-note">{SETTINGS_COPY.help}</p>}
      </div>
    </section>
  )
}

export default SettingsPanel
