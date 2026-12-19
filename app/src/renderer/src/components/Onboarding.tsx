import { useState } from 'react'
import type { TextSize, UserPreferences } from '../../../shared/preferences'
import { ONBOARDING_COPY } from '../copy/onboarding'

interface OnboardingProps {
  initialPreferences: UserPreferences
  onComplete: (preferences: UserPreferences) => Promise<void>
}

function Onboarding({ initialPreferences, onComplete }: OnboardingProps): React.JSX.Element {
  const [step, setStep] = useState(0)
  const [draft, setDraft] = useState(initialPreferences)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const finish = async (): Promise<void> => {
    setSaving(true)
    setError(null)
    try {
      await onComplete({ ...draft, onboardingComplete: true })
    } catch (saveError) {
      console.error(saveError)
      setError(
        saveError instanceof Error && saveError.message
          ? saveError.message
          : 'La présentation n’a pas pu être enregistrée. Réessayez.'
      )
    } finally {
      setSaving(false)
    }
  }

  const setTextSize = (textSize: TextSize): void =>
    setDraft((current) => ({ ...current, textSize }))

  return (
    <section className="onboarding-page" aria-labelledby="onboarding-title">
      <header className="screen-heading">
        <p aria-live="polite">{ONBOARDING_COPY.progress(step + 1)}</p>
        <h1 id="onboarding-title">
          {step === 0 && ONBOARDING_COPY.welcomeTitle}
          {step === 1 && ONBOARDING_COPY.nameTitle}
          {step === 2 && ONBOARDING_COPY.textSizeTitle}
          {step === 3 && ONBOARDING_COPY.choicesTitle}
        </h1>
      </header>

      {step === 0 && <p>{ONBOARDING_COPY.welcomeDescription}</p>}

      {step === 1 && (
        <div className="onboarding-card">
          <label htmlFor="onboarding-first-name">{ONBOARDING_COPY.nameLabel}</label>
          <input
            id="onboarding-first-name"
            autoComplete="given-name"
            maxLength={60}
            value={draft.firstName}
            onChange={(event) =>
              setDraft((current) => ({ ...current, firstName: event.target.value }))
            }
          />
          <p>{ONBOARDING_COPY.nameDescription}</p>
        </div>
      )}

      {step === 2 && (
        <fieldset className="onboarding-card">
          <legend>{ONBOARDING_COPY.textSizeDescription}</legend>
          {ONBOARDING_COPY.textSizes.map((option) => (
            <label className="text-size-option" key={option.value}>
              <input
                type="radio"
                name="onboarding-text-size"
                value={option.value}
                checked={draft.textSize === option.value}
                onChange={() => setTextSize(option.value)}
              />
              <span>
                <strong>{option.label}</strong>
                <span className={`text-size-sample text-size-sample-${option.value}`}>
                  {option.sample}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
      )}

      {step === 3 && (
        <div className="onboarding-card">
          <p>{ONBOARDING_COPY.choicesDescription}</p>
          <div className="onboarding-choices">
            <div>
              <span className="xpert-button onboarding-choice">{ONBOARDING_COPY.doItForMe}</span>
              <p>{ONBOARDING_COPY.doItForMeDescription}</p>
            </div>
            <div>
              <span className="xpert-button xpert-button-quiet onboarding-choice">
                {ONBOARDING_COPY.showMeHow}
              </span>
              <p>{ONBOARDING_COPY.showMeHowDescription}</p>
            </div>
          </div>
          <p className="onboarding-privacy">{ONBOARDING_COPY.privacyPromise}</p>
        </div>
      )}

      {error !== null && (
        <p className="workspace-error" role="alert">
          {error}
        </p>
      )}

      <div className="workspace-actions onboarding-actions">
        <button
          type="button"
          className="xpert-button xpert-button-quiet"
          onClick={() => void finish()}
          disabled={saving}
        >
          {ONBOARDING_COPY.skip}
        </button>
        {step > 0 && (
          <button
            type="button"
            className="xpert-button xpert-button-quiet"
            onClick={() => setStep((current) => current - 1)}
            disabled={saving}
          >
            {ONBOARDING_COPY.back}
          </button>
        )}
        {step < 3 ? (
          <button
            type="button"
            className="xpert-button"
            onClick={() => setStep((current) => current + 1)}
          >
            {ONBOARDING_COPY.next}
          </button>
        ) : (
          <button
            type="button"
            className="xpert-button"
            onClick={() => void finish()}
            disabled={saving}
          >
            {saving ? 'Enregistrement…' : ONBOARDING_COPY.finish}
          </button>
        )}
      </div>
    </section>
  )
}

export default Onboarding
