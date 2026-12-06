import { useEffect, useState } from 'react'
import { TRUSTED_CONTACTS_COPY as COPY } from '../copy/trusted-contacts'
import type {
  TrustedContact,
  TrustedEvent,
  TrustedInvitation,
  TrustedServiceInfo
} from '../../../shared/trusted-contacts'

type TrustedContactsPanelProps = { active: boolean }
type View = 'assisted' | 'caregiver'
type AuthMode = 'login' | 'register'
type IncomingRequest = Extract<TrustedEvent, { type: 'help_request' }> & {
  accepted: boolean
}

function TrustedContactsPanel({ active }: TrustedContactsPanelProps): React.JSX.Element {
  const [view, setView] = useState<View>('assisted')
  const [authMode, setAuthMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [accountEmail, setAccountEmail] = useState<string | null>(null)
  const [isListening, setIsListening] = useState(false)
  const [hasDeviceToken, setHasDeviceToken] = useState(false)
  const [contacts, setContacts] = useState<TrustedContact[]>([])
  const [invitation, setInvitation] = useState<TrustedInvitation | null>(null)
  const [invitationCode, setInvitationCode] = useState('')
  const [deviceLabel, setDeviceLabel] = useState('Mon ordinateur')
  const [incomingRequests, setIncomingRequests] = useState<IncomingRequest[]>([])
  const [serviceInfo, setServiceInfo] = useState<TrustedServiceInfo | null>(null)
  const [showSteps, setShowSteps] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  useEffect(() => {
    const unsubscribe = window.api.onTrustedEvent((event) => {
      if (event.type === 'help_request') {
        setIncomingRequests((current) => {
          if (current.some((request) => request.requestId === event.requestId)) {
            return current
          }
          return [...current, { ...event, accepted: false }]
        })
      } else if (event.type === 'error') {
        if (event.code === 'connection_lost') {
          setIsListening(false)
        }
        setError(event.message)
      }
    })
    return unsubscribe
  }, [])

  useEffect(() => {
    return window.api.onTrustedOpenHelp(() => {
      setError(null)
      setView('caregiver')
    })
  }, [])

  useEffect(() => {
    if (!active) {
      return undefined
    }

    let cancelled = false
    const loadCurrentView = async (): Promise<void> => {
      setError(null)
      const service = await window.api.getTrustedServiceInfo()
      if (!cancelled) {
        if (service.ok) {
          setServiceInfo(service.value)
        } else {
          setError(service.message)
          return
        }
      }
      const local = await window.api.getTrustedLocalStatus()
      if (!local.ok) {
        if (!cancelled) {
          setError(local.message)
        }
        return
      }
      if (cancelled) {
        return
      }
      setHasDeviceToken(local.value.hasDeviceToken)

      if (view === 'assisted' && local.value.hasDeviceToken) {
        const result = await window.api.listTrustedContacts()
        if (!cancelled) {
          if (result.ok) {
            setContacts(result.value)
          } else {
            setError(result.message)
          }
        }
      }

      if (view === 'caregiver' && local.value.caregiverEmail) {
        const account = await window.api.getTrustedCaregiverStatus()
        if (!cancelled) {
          if (!account.ok) {
            setAccountEmail(null)
            setIsListening(false)
            setError(account.message)
          } else if (account.value) {
            setAccountEmail(account.value.email)
            const listening = await window.api.startTrustedEvents('caregiver')
            if (!cancelled) {
              setIsListening(listening.ok)
              if (!listening.ok) {
                setError(listening.message)
              } else {
                setStatusMessage(COPY.monitoringReady)
              }
            }
          } else {
            setAccountEmail(null)
            setIsListening(false)
          }
        }
      } else if (view === 'caregiver') {
        setAccountEmail(null)
        setIsListening(false)
      }
    }

    void loadCurrentView()
    return () => {
      cancelled = true
    }
  }, [active, view])

  const handleAuthentication = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    setStatusMessage(null)
    const result =
      authMode === 'login'
        ? await window.api.loginTrustedCaregiver(email, password)
        : await window.api.registerTrustedCaregiver(email, password)
    if (!result.ok) {
      setIsListening(false)
      setError(result.message)
      setBusy(false)
      return
    }
    setAccountEmail(result.value.email)
    setPassword('')
    setStatusMessage(`Vous êtes connecté avec ${result.value.email}.`)
    const listening = await window.api.startTrustedEvents('caregiver')
    if (!listening.ok) {
      setIsListening(false)
      setError(listening.message)
    } else {
      setIsListening(true)
    }
    setBusy(false)
  }

  const handleLogout = async (): Promise<void> => {
    setBusy(true)
    const result = await window.api.logoutTrustedCaregiver()
    if (!result.ok) {
      setError(result.message)
    } else {
      setAccountEmail(null)
      setIsListening(false)
      setIncomingRequests([])
      setStatusMessage('Vous êtes déconnecté.')
    }
    setBusy(false)
  }

  const handleStartListening = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    const result = await window.api.startTrustedEvents('caregiver')
    if (!result.ok) {
      setIsListening(false)
      setError(result.message)
    } else {
      setIsListening(true)
      setStatusMessage(COPY.monitoringReady)
    }
    setBusy(false)
  }

  const handleCreateInvitation = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    const result = await window.api.createTrustedInvitation()
    if (result.ok) {
      setInvitation(result.value)
    } else {
      setError(result.message)
    }
    setBusy(false)
  }

  const handlePair = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const result = await window.api.pairTrustedDevice(invitationCode, deviceLabel)
    if (result.ok) {
      setHasDeviceToken(true)
      setContacts((current) => [
        ...current.filter((contact) => contact.id !== result.value.id),
        result.value
      ])
      setInvitationCode('')
      setStatusMessage(`Le compte ${result.value.email} est maintenant dans vos proches.`)
    } else {
      setError(result.message)
    }
    setBusy(false)
  }

  const handleRemove = async (contact: TrustedContact): Promise<void> => {
    setBusy(true)
    setError(null)
    const result = await window.api.removeTrustedContact(contact.id)
    if (result.ok) {
      setContacts((current) => current.filter((item) => item.id !== contact.id))
      setStatusMessage(`${contact.email} a été retiré de vos proches.`)
    } else {
      setError(result.message)
    }
    setBusy(false)
  }

  const handleRevokeDevice = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    const result = await window.api.revokeTrustedDevice()
    if (result.ok) {
      setHasDeviceToken(false)
      setContacts([])
      setStatusMessage(
        'Cet appareil est révoqué. Un nouveau code sera nécessaire pour le réappairer.'
      )
    } else {
      setError(result.message)
    }
    setBusy(false)
  }

  const handleAccept = async (request: IncomingRequest): Promise<void> => {
    setBusy(true)
    setError(null)
    const result = await window.api.acceptTrustedHelpRequest(request.requestId)
    if (result.ok) {
      setIncomingRequests((current) =>
        current.map((item) =>
          item.requestId === request.requestId ? { ...item, accepted: true } : item
        )
      )
      setStatusMessage('Demande acceptée. Xpert attend la confirmation de partage de votre proche.')
    } else {
      setError(result.message)
    }
    setBusy(false)
  }

  return (
    <section className="workspace-page trusted-contacts-page" hidden={!active}>
      <header className="screen-heading">
        <h1>{COPY.pageTitle}</h1>
        <p>{COPY.pageDescription}</p>
      </header>
      {serviceInfo?.localOnly && (
        <p className="workspace-warning" role="note">
          {COPY.localOnlyWarning(serviceInfo.origin)}
        </p>
      )}

      <div className="help-role-switch" role="group" aria-label="Choisir le type de compte">
        <button
          type="button"
          aria-pressed={view === 'assisted'}
          onClick={() => {
            setError(null)
            setView('assisted')
          }}
        >
          {COPY.assistedTab}
        </button>
        <button
          type="button"
          aria-pressed={view === 'caregiver'}
          onClick={() => {
            setError(null)
            setView('caregiver')
          }}
        >
          {COPY.caregiverTab}
        </button>
      </div>

      {view === 'assisted' ? (
        <>
          <section className="workspace-card">
            <h2>{COPY.deviceTitle}</h2>
            <p>{COPY.deviceDescription}</p>
            <button
              className="xpert-button xpert-button-quiet"
              type="button"
              aria-expanded={showSteps}
              onClick={() => setShowSteps((shown) => !shown)}
            >
              {showSteps ? COPY.hideSteps : COPY.showSteps}
            </button>
            {showSteps && (
              <ol className="workspace-steps">
                {COPY.pairingSteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            )}
            <form className="trusted-pair-form" onSubmit={(event) => void handlePair(event)}>
              <label htmlFor="trusted-device-label">{COPY.deviceNameLabel}</label>
              <input
                id="trusted-device-label"
                autoComplete="off"
                maxLength={80}
                value={deviceLabel}
                onChange={(event) => setDeviceLabel(event.target.value)}
              />
              <label htmlFor="trusted-invitation-code">{COPY.invitationCodeLabel}</label>
              <input
                id="trusted-invitation-code"
                autoComplete="one-time-code"
                maxLength={64}
                value={invitationCode}
                onChange={(event) =>
                  setInvitationCode(event.target.value.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64))
                }
              />
              <button
                className="xpert-button"
                type="submit"
                disabled={busy || invitationCode.length < 10}
              >
                {busy ? 'Appairage…' : COPY.pair}
              </button>
            </form>
          </section>

          <section className="workspace-card" aria-live="polite">
            <h2>{COPY.pairedTitle}</h2>
            {!hasDeviceToken && <p>{COPY.noContacts}</p>}
            {hasDeviceToken && contacts.length === 0 && <p>{COPY.noContacts}</p>}
            {contacts.length > 0 && (
              <ul className="trusted-contact-list">
                {contacts.map((contact) => (
                  <li key={contact.id}>
                    <span>{contact.email}</span>
                    <button
                      className="xpert-button xpert-button-quiet"
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRemove(contact)}
                    >
                      {COPY.remove}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {hasDeviceToken && (
              <p className="workspace-note">
                <strong>{COPY.revokeWarning}</strong>
                <br />
                <button
                  className="xpert-button xpert-button-quiet"
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRevokeDevice()}
                >
                  {COPY.revokeDevice}
                </button>
              </p>
            )}
          </section>
        </>
      ) : (
        <section className="workspace-card">
          <h2>{COPY.caregiverTitle}</h2>
          <p>{COPY.caregiverDescription}</p>
          <button
            className="xpert-button xpert-button-quiet"
            type="button"
            aria-expanded={showSteps}
            onClick={() => setShowSteps((shown) => !shown)}
          >
            {showSteps ? COPY.hideSteps : COPY.showSteps}
          </button>
          {showSteps && (
            <ol className="workspace-steps">
              {COPY.accountSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          )}

          {accountEmail ? (
            <>
              <p role="status">Connecté : {accountEmail}</p>
              <p className="workspace-note">
                {isListening ? COPY.monitoringReady : COPY.monitoringUnavailable}
              </p>
              <div className="workspace-actions">
                <button
                  className="xpert-button"
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCreateInvitation()}
                >
                  {COPY.invite}
                </button>
                <button
                  className="xpert-button xpert-button-quiet"
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStartListening()}
                >
                  {COPY.connectEvents}
                </button>
                <button
                  className="xpert-button xpert-button-quiet"
                  type="button"
                  disabled={busy}
                  onClick={() => void handleLogout()}
                >
                  {COPY.logout}
                </button>
              </div>
              {invitation && (
                <div className="trusted-invitation" role="status">
                  <h3>{COPY.invitationTitle}</h3>
                  <output aria-label={COPY.invitationTitle}>{invitation.code}</output>
                  <p>{COPY.inviteExpiry}</p>
                </div>
              )}
              {incomingRequests.length > 0 && (
                <section className="trusted-incoming" aria-live="polite">
                  <h3>{COPY.incomingTitle}</h3>
                  <ul>
                    {incomingRequests.map((request) => (
                      <li key={request.requestId}>
                        <span>{request.deviceLabel}</span>
                        <button
                          className="xpert-button"
                          type="button"
                          disabled={busy || request.accepted}
                          onClick={() => void handleAccept(request)}
                        >
                          {request.accepted ? 'En attente de connexion…' : COPY.accept}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          ) : (
            <>
              <div className="trusted-auth-mode" role="group" aria-label="Mode de connexion">
                <button
                  className="xpert-button xpert-button-quiet"
                  type="button"
                  aria-pressed={authMode === 'login'}
                  onClick={() => setAuthMode('login')}
                >
                  Se connecter
                </button>
                <button
                  className="xpert-button xpert-button-quiet"
                  type="button"
                  aria-pressed={authMode === 'register'}
                  onClick={() => setAuthMode('register')}
                >
                  Créer un compte
                </button>
              </div>
              <form
                className="trusted-auth-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  void handleAuthentication()
                }}
              >
                <label htmlFor="trusted-email">{COPY.emailLabel}</label>
                <input
                  id="trusted-email"
                  autoComplete="email"
                  type="email"
                  maxLength={254}
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
                <label htmlFor="trusted-password">{COPY.passwordLabel}</label>
                <input
                  id="trusted-password"
                  autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                  type="password"
                  minLength={12}
                  maxLength={128}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <button className="xpert-button" type="submit" disabled={busy}>
                  {busy ? 'Connexion…' : authMode === 'login' ? COPY.login : COPY.register}
                </button>
              </form>
            </>
          )}
        </section>
      )}

      {statusMessage && (
        <p className="workspace-status" role="status">
          {statusMessage}
        </p>
      )}
      {error && (
        <p className="workspace-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

export default TrustedContactsPanel
