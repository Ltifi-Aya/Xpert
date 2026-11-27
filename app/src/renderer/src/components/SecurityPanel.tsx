import { useState, type FormEvent } from 'react'
import { SECURITY_COPY } from '../copy/security'
import { estimatePasswordStrength, type PasswordFeedback } from '../workspaces/password-strength'
import { assessLink, type LinkAssessment } from '../workspaces/security'

function SecurityPanel(): React.JSX.Element {
  const [link, setLink] = useState('')
  const [linkAssessment, setLinkAssessment] = useState<LinkAssessment | null>(null)
  const [password, setPassword] = useState('')
  const [passwordFeedback, setPasswordFeedback] = useState<PasswordFeedback | null>(null)
  const [linkError, setLinkError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [showLinkHow, setShowLinkHow] = useState(false)
  const [showPasswordHow, setShowPasswordHow] = useState(false)

  const submitLink = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    setLinkError(null)
    setLinkAssessment(null)
    try {
      if (!link.trim()) {
        setLinkError(SECURITY_COPY.noLink)
        return
      }
      setLinkAssessment(assessLink(link))
    } catch (error) {
      console.error(error)
      setLinkError(SECURITY_COPY.error)
    }
  }

  const submitPassword = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    setPasswordError(null)
    if (!password) {
      setPasswordFeedback(null)
      setPasswordError(SECURITY_COPY.passwordNoInput)
      return
    }

    try {
      setPasswordFeedback(estimatePasswordStrength(password))
    } catch {
      setPasswordFeedback(null)
      setPasswordError(SECURITY_COPY.passwordError)
    }
  }

  return (
    <section className="workspace-page security-page">
      <header className="screen-heading">
        <h1>{SECURITY_COPY.title}</h1>
        <p>{SECURITY_COPY.description}</p>
      </header>

      <section className="workspace-card" aria-labelledby="link-check-title">
        <h2 id="link-check-title">{SECURITY_COPY.linkTitle}</h2>
        <form onSubmit={submitLink}>
          <label className="workspace-label" htmlFor="suspicious-link">
            {SECURITY_COPY.linkLabel}
          </label>
          <input
            id="suspicious-link"
            autoComplete="url"
            type="text"
            value={link}
            placeholder={SECURITY_COPY.linkPlaceholder}
            onChange={(event) => {
              setLink(event.target.value)
              setLinkAssessment(null)
              setLinkError(null)
            }}
          />
          <div className="workspace-actions">
            <button className="xpert-button" type="submit">
              {SECURITY_COPY.checkLink}
            </button>
            <button
              className="xpert-button xpert-button-quiet"
              type="button"
              aria-expanded={showLinkHow}
              onClick={() => setShowLinkHow((shown) => !shown)}
            >
              {SECURITY_COPY.linkHow}
            </button>
            <button
              className="xpert-button xpert-button-quiet"
              type="button"
              onClick={() => {
                setLink('')
                setLinkAssessment(null)
                setLinkError(null)
              }}
            >
              {SECURITY_COPY.clearLink}
            </button>
          </div>
        </form>
        {showLinkHow && (
          <ol className="workspace-steps">
            {SECURITY_COPY.linkHowSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        )}
        {linkError && (
          <p className="workspace-error" role="alert">
            {linkError}
          </p>
        )}
        {linkAssessment && (
          <div className={`link-verdict link-verdict-${linkAssessment.verdict}`} aria-live="polite">
            <h3>{SECURITY_COPY.verdicts[linkAssessment.verdict]}</h3>
            {linkAssessment.host && <p>{linkAssessment.host}</p>}
            <ul>
              {SECURITY_COPY.verdictReasons(linkAssessment.reasons).map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
            <p className="link-disclaimer">{SECURITY_COPY.linkDisclaimer}</p>
          </div>
        )}
      </section>

      <section className="workspace-card" aria-labelledby="password-check-title">
        <h2 id="password-check-title">{SECURITY_COPY.passwordTitle}</h2>
        <p>{SECURITY_COPY.passwordDescription}</p>
        <form onSubmit={submitPassword}>
          <label className="workspace-label" htmlFor="password-strength">
            {SECURITY_COPY.passwordLabel}
          </label>
          <input
            id="password-strength"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={password}
            maxLength={256}
            onChange={(event) => {
              setPassword(event.target.value)
              setPasswordFeedback(null)
              setPasswordError(null)
            }}
          />
          <p className="workspace-note">{SECURITY_COPY.noPlaintext}</p>
          <div className="workspace-actions">
            <button className="xpert-button" type="submit">
              {SECURITY_COPY.checkPassword}
            </button>
            <button
              className="xpert-button xpert-button-quiet"
              type="button"
              onClick={() => {
                setPassword('')
                setPasswordFeedback(null)
                setPasswordError(null)
              }}
            >
              {SECURITY_COPY.clearPassword}
            </button>
          </div>
        </form>
        {passwordError && (
          <p className="workspace-error" role="alert">
            {passwordError}
          </p>
        )}
        <button
          className="xpert-button xpert-button-quiet"
          type="button"
          aria-expanded={showPasswordHow}
          onClick={() => setShowPasswordHow((shown) => !shown)}
        >
          {SECURITY_COPY.passwordHow}
        </button>
        {showPasswordHow && (
          <ol className="workspace-steps">
            {SECURITY_COPY.passwordHowSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        )}
        {passwordFeedback && (
          <div className="password-feedback" aria-live="polite">
            <h3>
              {SECURITY_COPY.passwordStrength[passwordFeedback.score]}
              <span className="sr-only">, niveau {passwordFeedback.score} sur 4</span>
            </h3>
            <progress
              max="4"
              value={passwordFeedback.score}
              aria-label={`Solidité estimée : ${SECURITY_COPY.passwordStrength[passwordFeedback.score]}`}
            />
            {passwordFeedback.warning && <p>{passwordFeedback.warning}</p>}
            {passwordFeedback.suggestions.length > 0 && (
              <ul>
                {passwordFeedback.suggestions.map((suggestion) => (
                  <li key={suggestion}>{suggestion}</li>
                ))}
              </ul>
            )}
            <p className="workspace-note">{SECURITY_COPY.scoreContext}</p>
          </div>
        )}
      </section>

      <section className="workspace-card" aria-labelledby="security-reference-title">
        <h2 id="security-reference-title">{SECURITY_COPY.referencesTitle}</h2>
        <div className="workspace-reference-grid">
          {SECURITY_COPY.cards.map((card) => (
            <article key={card.title}>
              <h3>{card.title}</h3>
              <ol>
                {card.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </article>
          ))}
        </div>
      </section>
    </section>
  )
}

export default SecurityPanel
