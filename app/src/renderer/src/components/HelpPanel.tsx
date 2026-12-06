import { useEffect, useRef, useState } from 'react'
import { TRUSTED_CONTACTS_COPY as TRUSTED_COPY } from '../copy/trusted-contacts'
import type { TrustedServiceInfo } from '../../../shared/trusted-contacts'

export type HelpRole = 'assisted' | 'helper'
type AssistedMode = 'choose' | 'requesting' | 'legacy'
type Status =
  | 'idle'
  | 'connecting'
  | 'waiting'
  | 'waiting-for-caregiver'
  | 'incoming'
  | 'starting-share'
  | 'joining'
  | 'waiting-consent'
  | 'sharing'
  | 'watching'
  | 'stopped'
  | 'error'
type Pointer = { x: number; y: number } | null

const STUN_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }]

const ERROR_MESSAGES: Record<string, string> = {
  invalid_or_expired: 'Code faux ou expiré. Vérifiez le code auprès de votre proche.',
  rate_limited: 'Trop d’essais. Attendez quelques minutes avant de réessayer.',
  connection_lost: 'La connexion avec votre proche a été interrompue.',
  session_expired: 'Le code d’aide a expiré. Demandez un nouveau code.',
  consent_required: 'Le partage doit être accepté avant la connexion.',
  invalid_message: 'La connexion a rencontré un problème. Réessayez.',
  declined: 'La demande de partage a été refusée.'
}

type ServerMessage = {
  type?: string
  code?: string
  message?: string
  name?: string
  expiresIn?: number
  signalType?: 'offer' | 'answer' | 'ice'
  data?: RTCSessionDescriptionInit | RTCIceCandidateInit
}

function send(socket: WebSocket, message: Record<string, unknown>): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message))
  }
}

function readableServerError(message: ServerMessage): string {
  return (
    ERROR_MESSAGES[message.code ?? message.type ?? ''] ??
    message.message ??
    'La connexion avec votre proche a été interrompue.'
  )
}

function HelpPanel({
  active,
  onOpenTrustedContacts,
  role,
  onRoleChange
}: {
  active: boolean
  onOpenTrustedContacts: () => void
  role: HelpRole
  onRoleChange: (role: HelpRole) => void
}): React.JSX.Element {
  const [assistedMode, setAssistedMode] = useState<AssistedMode>('choose')
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState<string | null>(null)
  const [sessionCode, setSessionCode] = useState<string | null>(null)
  const [helperName, setHelperName] = useState('')
  const [enteredCode, setEnteredCode] = useState('')
  const [trustedRequestId, setTrustedRequestId] = useState<string | null>(null)
  const [showHelpSteps, setShowHelpSteps] = useState(false)
  const [serviceInfo, setServiceInfo] = useState<TrustedServiceInfo | null>(null)
  const [pointer, setPointer] = useState<Pointer>(null)
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null)
  const [busy, setBusy] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const socketRef = useRef<WebSocket | null>(null)
  const peerRef = useRef<RTCPeerConnection | null>(null)
  const localStreamRef = useRef<MediaStream | null>(null)
  const dataChannelRef = useRef<RTCDataChannel | null>(null)
  const localVideoRef = useRef<HTMLVideoElement>(null)
  const remoteVideoRef = useRef<HTMLVideoElement>(null)
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([])
  const expectedCloseRef = useRef(false)
  const roleRef = useRef<HelpRole>(role)
  const trustedRequestRef = useRef<{ requestId: string; caregiverEmail: string } | null>(null)
  const serviceInfoRef = useRef<TrustedServiceInfo | null>(null)

  const cleanup = (notifyPeer: boolean): void => {
    const socket = socketRef.current
    expectedCloseRef.current = true
    if (socket && notifyPeer) {
      send(socket, { type: 'end' })
    }
    socket?.close()
    peerRef.current?.close()
    dataChannelRef.current?.close()
    localStreamRef.current?.getTracks().forEach((track) => track.stop())
    socketRef.current = null
    peerRef.current = null
    localStreamRef.current = null
    dataChannelRef.current = null
    pendingCandidatesRef.current = []
    setLocalStream(null)
    setRemoteStream(null)
    setPointer(null)
  }

  const fail = (message: string): void => {
    const requestId = trustedRequestRef.current?.requestId ?? trustedRequestId
    if (requestId) {
      void window.api.cancelTrustedHelpRequest(requestId).then((result) => {
        if (!result.ok) {
          setError(result.message)
        }
      })
      trustedRequestRef.current = null
      setTrustedRequestId(null)
    }
    cleanup(false)
    void window.api.stopTrustedEvents()
    setError(message)
    setStatus('error')
  }

  const sendSignal = (
    socket: WebSocket,
    signalType: 'offer' | 'answer' | 'ice',
    data: RTCSessionDescriptionInit | RTCIceCandidateInit
  ): void => {
    send(socket, { type: 'signal', signalType, data })
  }

  const makePeerConnection = (socket: WebSocket, isAssisted: boolean): RTCPeerConnection => {
    const peer = new RTCPeerConnection({ iceServers: STUN_SERVERS })
    peerRef.current = peer
    peer.onicecandidate = (event) => {
      if (event.candidate) {
        sendSignal(socket, 'ice', event.candidate.toJSON())
      }
    }
    peer.onconnectionstatechange = () => {
      if (
        peerRef.current === peer &&
        ['disconnected', 'failed', 'closed'].includes(peer.connectionState)
      ) {
        fail('La connexion avec votre proche a été interrompue.')
      }
    }
    peer.ontrack = (event) => {
      if (!isAssisted && event.streams[0]) {
        setRemoteStream(event.streams[0])
        setStatus('watching')
      }
    }
    if (isAssisted) {
      const channel = peer.createDataChannel('pointer')
      dataChannelRef.current = channel
      channel.onmessage = (event) => {
        try {
          const value: unknown = JSON.parse(event.data)
          if (
            typeof value === 'object' &&
            value !== null &&
            'x' in value &&
            'y' in value &&
            typeof value.x === 'number' &&
            typeof value.y === 'number' &&
            value.x >= 0 &&
            value.x <= 1 &&
            value.y >= 0 &&
            value.y <= 1
          ) {
            setPointer({ x: value.x, y: value.y })
            window.setTimeout(() => setPointer(null), 1800)
          }
        } catch (parseError) {
          console.error('Invalid pointer message', parseError)
        }
      }
    } else {
      peer.ondatachannel = (event) => {
        dataChannelRef.current = event.channel
      }
    }
    return peer
  }

  const applySignal = async (socket: WebSocket, message: ServerMessage): Promise<void> => {
    const peer = peerRef.current
    if (!peer || !message.signalType || !message.data) {
      return
    }
    if (message.signalType === 'offer') {
      await peer.setRemoteDescription(message.data as RTCSessionDescriptionInit)
      for (const candidate of pendingCandidatesRef.current) {
        await peer.addIceCandidate(candidate)
      }
      pendingCandidatesRef.current = []
      const answer = await peer.createAnswer()
      await peer.setLocalDescription(answer)
      sendSignal(socket, 'answer', answer)
      return
    }
    if (message.signalType === 'answer') {
      await peer.setRemoteDescription(message.data as RTCSessionDescriptionInit)
      for (const candidate of pendingCandidatesRef.current) {
        await peer.addIceCandidate(candidate)
      }
      pendingCandidatesRef.current = []
      return
    }
    const candidate = message.data as RTCIceCandidateInit
    if (peer.remoteDescription) {
      await peer.addIceCandidate(candidate)
    } else {
      pendingCandidatesRef.current.push(candidate)
    }
  }

  const handleSocketMessage = async (socket: WebSocket, message: ServerMessage): Promise<void> => {
    if (socketRef.current !== socket) {
      return
    }
    if (message.type === 'error') {
      fail(readableServerError(message))
      return
    }
    if (message.type === 'created') {
      setSessionCode(message.code ?? null)
      setStatus('waiting')
      const request = trustedRequestRef.current
      if (request && message.code) {
        const result = await window.api.attachTrustedSessionCode(request.requestId, message.code)
        if (!result.ok) {
          fail(result.message)
          return
        }
      }
      return
    }
    if (message.type === 'incoming') {
      setStatus('incoming')
      const name = message.name ?? 'Votre proche'
      let accepted: boolean
      try {
        accepted = await window.api.confirmScreenShare(name)
      } catch (dialogError) {
        console.error(dialogError)
        fail('Impossible d’afficher la demande de partage. Réessayez.')
        return
      }
      if (socketRef.current !== socket || socket.readyState !== WebSocket.OPEN) {
        return
      }
      if (!accepted) {
        send(socket, { type: 'decline' })
        let refusalMessage = 'Vous avez refusé le partage d’écran.'
        const requestId = trustedRequestRef.current?.requestId
        if (requestId) {
          const result = await window.api.cancelTrustedHelpRequest(requestId)
          if (!result.ok) {
            refusalMessage = `${refusalMessage} ${result.message}`
          }
          trustedRequestRef.current = null
          setTrustedRequestId(null)
          await window.api.stopTrustedEvents()
        }
        setError(refusalMessage)
        cleanup(false)
        setStatus('stopped')
        return
      }

      setStatus('starting-share')
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false
        })
        if (socketRef.current !== socket || socket.readyState !== WebSocket.OPEN) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        localStreamRef.current = stream
        setLocalStream(stream)
        const peer = makePeerConnection(socket, true)
        stream.getTracks().forEach((track) => {
          peer.addTrack(track, stream)
          track.addEventListener(
            'ended',
            () => {
              if (socketRef.current === socket) {
                fail('Le partage d’écran a été arrêté.')
              }
            },
            { once: true }
          )
        })
        send(socket, { type: 'accept' })
      } catch (captureError) {
        console.error(captureError)
        send(socket, { type: 'decline' })
        const denied =
          captureError instanceof DOMException && captureError.name === 'NotAllowedError'
        fail(
          denied
            ? 'Le partage de votre écran a été refusé.'
            : 'Impossible de partager votre écran. Vérifiez les autorisations, puis réessayez.'
        )
      }
      return
    }
    if (message.type === 'waiting_for_consent') {
      setStatus('waiting-consent')
      return
    }
    if (message.type === 'accepted') {
      if (roleRef.current === 'assisted') {
        setStatus('sharing')
        const peer = peerRef.current
        if (!peer) {
          fail('La connexion avec votre proche a été interrompue.')
          return
        }
        const offer = await peer.createOffer()
        await peer.setLocalDescription(offer)
        sendSignal(socket, 'offer', offer)
      } else {
        makePeerConnection(socket, false)
      }
      return
    }
    if (message.type === 'signal') {
      try {
        await applySignal(socket, message)
      } catch (signalError) {
        console.error(signalError)
        fail('La connexion avec votre proche a été interrompue.')
      }
      return
    }
    if (message.type === 'declined') {
      fail(ERROR_MESSAGES.declined)
      return
    }
    if (message.type === 'ended') {
      fail('La connexion avec votre proche a été interrompue.')
    }
  }

  const openSocket = async (onOpen: (socket: WebSocket) => void): Promise<void> => {
    setError(null)
    setStatus('connecting')
    expectedCloseRef.current = false
    let currentServiceInfo = serviceInfoRef.current
    if (!currentServiceInfo) {
      const result = await window.api.getTrustedServiceInfo()
      if (!result.ok) {
        setError(result.message)
        setStatus('error')
        return
      }
      currentServiceInfo = result.value
      serviceInfoRef.current = currentServiceInfo
      setServiceInfo(currentServiceInfo)
    }
    let socket: WebSocket
    try {
      socket = new WebSocket(currentServiceInfo.signalingUrl)
    } catch (socketError) {
      console.error(socketError)
      fail('Impossible de joindre le service d’aide. Vérifiez votre connexion et réessayez.')
      return
    }
    socketRef.current = socket
    socket.onopen = () => onOpen(socket)
    socket.onmessage = (event) => {
      try {
        const message: unknown = JSON.parse(String(event.data))
        if (typeof message === 'object' && message !== null) {
          void handleSocketMessage(socket, message as ServerMessage)
        }
      } catch (parseError) {
        console.error(parseError)
        fail('La connexion avec votre proche a été interrompue.')
      }
    }
    socket.onerror = () => {
      if (!expectedCloseRef.current) {
        fail('Impossible de joindre le service d’aide. Vérifiez votre connexion et réessayez.')
      }
    }
    socket.onclose = () => {
      if (!expectedCloseRef.current && socketRef.current === socket) {
        fail('La connexion avec votre proche a été interrompue.')
      }
    }
  }

  const startAssistedSession = (handoff?: { requestId: string; caregiverEmail: string }): void => {
    trustedRequestRef.current = handoff
      ? { requestId: handoff.requestId, caregiverEmail: handoff.caregiverEmail }
      : null
    setTrustedRequestId(handoff?.requestId ?? null)
    setAssistedMode(handoff ? 'requesting' : 'legacy')
    setSessionCode(null)
    void openSocket((socket) => send(socket, { type: 'create', name: 'Votre proche' }))
  }

  const joinSession = (providedCode?: string, providedName?: string): void => {
    const code = (providedCode ?? enteredCode).trim()
    const name = (providedName ?? helperName).trim()
    if (!/^\d{6}$/.test(code)) {
      setError('Saisissez le code à six chiffres donné par votre proche.')
      setStatus('error')
      return
    }
    if (!name) {
      setError('Saisissez votre prénom pour que votre proche vous reconnaisse.')
      setStatus('error')
      return
    }
    void openSocket((socket) => send(socket, { type: 'join', code, name }))
    setStatus('joining')
  }

  const requestTrustedHelp = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    const result = await window.api.createTrustedHelpRequest()
    if (!result.ok) {
      setError(result.message)
      setStatus('error')
      setBusy(false)
      return
    }
    trustedRequestRef.current = { requestId: result.value.id, caregiverEmail: '' }
    setTrustedRequestId(result.value.id)
    setAssistedMode('requesting')
    setStatus('waiting-for-caregiver')
    setBusy(false)
  }

  const cancelTrustedHelp = async (): Promise<void> => {
    const requestId = trustedRequestRef.current?.requestId ?? trustedRequestId
    if (requestId) {
      const result = await window.api.cancelTrustedHelpRequest(requestId)
      if (!result.ok) {
        setError(result.message)
        return
      }
    }
    trustedRequestRef.current = null
    setTrustedRequestId(null)
    setStatusMessage(null)
    setStatus('idle')
    setAssistedMode('choose')
    await window.api.stopTrustedEvents()
  }

  const stopSession = async (): Promise<void> => {
    const requestId = trustedRequestRef.current?.requestId ?? trustedRequestId
    cleanup(true)
    setSessionCode(null)
    trustedRequestRef.current = null
    setTrustedRequestId(null)
    if (requestId) {
      const result = await window.api.cancelTrustedHelpRequest(requestId)
      if (!result.ok) {
        setError(result.message)
        setStatus('error')
        return
      }
    }
    await window.api.stopTrustedEvents()
    setError(null)
    setStatusMessage(null)
    setAssistedMode(requestId ? 'choose' : 'legacy')
    setStatus('stopped')
  }

  const switchRole = async (nextRole: HelpRole): Promise<void> => {
    if (nextRole === role) {
      return
    }
    if (trustedRequestRef.current) {
      const result = await window.api.cancelTrustedHelpRequest(trustedRequestRef.current.requestId)
      if (!result.ok) {
        setError(result.message)
        return
      }
      trustedRequestRef.current = null
      setTrustedRequestId(null)
    }
    if (socketRef.current) {
      cleanup(true)
    }
    await window.api.stopTrustedEvents()
    roleRef.current = nextRole
    onRoleChange(nextRole)
    setSessionCode(null)
    setError(null)
    setStatusMessage(null)
    setStatus('idle')
    if (nextRole === 'assisted') {
      setAssistedMode('choose')
    }
  }

  const showPointer = (event: React.MouseEvent<HTMLVideoElement>): void => {
    const channel = dataChannelRef.current
    const bounds = event.currentTarget.getBoundingClientRect()
    if (channel?.readyState !== 'open' || bounds.width <= 0 || bounds.height <= 0) {
      return
    }
    const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width))
    const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height))
    channel.send(JSON.stringify({ x, y }))
  }

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream
    }
  }, [localStream])

  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream
    }
  }, [remoteStream])

  useEffect(() => {
    if (!active) {
      return undefined
    }
    let cancelled = false
    void window.api.getTrustedServiceInfo().then((result) => {
      if (cancelled) {
        return
      }
      if (result.ok) {
        serviceInfoRef.current = result.value
        setServiceInfo(result.value)
      } else {
        setError(result.message)
      }
    })
    return () => {
      cancelled = true
    }
  }, [active])

  useEffect(() => {
    roleRef.current = role
  }, [role])

  useEffect(() => {
    startAssistedSessionRef.current = startAssistedSession
    joinSessionRef.current = joinSession
  })

  const startAssistedSessionRef = useRef(startAssistedSession)
  const joinSessionRef = useRef(joinSession)

  useEffect(() => {
    return window.api.onTrustedEvent((event) => {
      if (event.type === 'request_accepted') {
        roleRef.current = 'assisted'
        onRoleChange('assisted')
        trustedRequestRef.current = {
          requestId: event.requestId,
          caregiverEmail: event.caregiverEmail
        }
        setTrustedRequestId(event.requestId)
        setAssistedMode('requesting')
        startAssistedSessionRef.current({
          requestId: event.requestId,
          caregiverEmail: event.caregiverEmail
        })
      } else if (event.type === 'session_ready') {
        roleRef.current = 'helper'
        onRoleChange('helper')
        setHelperName(event.caregiverEmail)
        setEnteredCode(event.code)
        joinSessionRef.current(event.code, event.caregiverEmail)
      }
    })
  }, [onRoleChange])

  useEffect(
    () => () => {
      cleanup(true)
    },
    []
  )

  const isSharing = localStream !== null

  return (
    <>
      {isSharing && (
        <aside className="help-share-banner" role="status">
          <strong>Votre écran est partagé</strong>
          <button type="button" onClick={stopSession}>
            Arrêter
          </button>
        </aside>
      )}

      <section className="help-page" hidden={!active}>
        <header className="screen-heading">
          <h1>Aide-moi</h1>
          <p>Un proche vous montre où cliquer. Vous gardez le contrôle de votre ordinateur.</p>
        </header>
        {serviceInfo?.localOnly && (
          <p className="workspace-warning" role="note">
            {TRUSTED_COPY.localOnlyWarning(serviceInfo.origin)}
          </p>
        )}

        <div className="help-role-switch" role="group" aria-label="Choisir le type d’aide">
          <button
            type="button"
            aria-pressed={role === 'assisted'}
            onClick={() => void switchRole('assisted')}
          >
            J’ai besoin d’aide
          </button>
          <button
            type="button"
            aria-pressed={role === 'helper'}
            onClick={() => void switchRole('helper')}
          >
            J’aide un proche
          </button>
        </div>

        {role === 'assisted' ? (
          <section className="help-card" aria-live="polite">
            {assistedMode === 'choose' && (
              <>
                <h2>{TRUSTED_COPY.helpPreventTitle}</h2>
                <p>{TRUSTED_COPY.helpPreventDescription}</p>
                <div className="workspace-actions">
                  <button
                    className="xpert-button"
                    type="button"
                    disabled={busy}
                    onClick={() => void requestTrustedHelp()}
                  >
                    {busy ? 'Envoi…' : TRUSTED_COPY.helpPrevent}
                  </button>
                  <button
                    className="xpert-button xpert-button-quiet"
                    type="button"
                    aria-expanded={showHelpSteps}
                    onClick={() => setShowHelpSteps((shown) => !shown)}
                  >
                    {showHelpSteps ? 'Masquer les étapes' : TRUSTED_COPY.showSteps}
                  </button>
                </div>
                {showHelpSteps && (
                  <ol className="workspace-steps">
                    {TRUSTED_COPY.pairingSteps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                )}
                <p>
                  <button
                    className="xpert-button xpert-button-quiet"
                    type="button"
                    onClick={onOpenTrustedContacts}
                  >
                    {TRUSTED_COPY.openContacts}
                  </button>
                </p>
                <button
                  className="help-fallback-link"
                  type="button"
                  onClick={() => {
                    setAssistedMode('legacy')
                    setError(null)
                    setStatus('idle')
                  }}
                >
                  {TRUSTED_COPY.helpFallback}
                </button>
              </>
            )}
            {assistedMode === 'requesting' && (
              <>
                <h2>{TRUSTED_COPY.helpPreventTitle}</h2>
                <p role="status">
                  {status === 'waiting-for-caregiver'
                    ? TRUSTED_COPY.waitingForCaregiver
                    : status === 'connecting' || status === 'waiting'
                      ? 'Votre proche a accepté. Préparation de la connexion sécurisée…'
                      : status === 'incoming'
                        ? 'Répondez à la confirmation native pour partager votre écran.'
                        : 'La demande d’aide est en cours.'}
                </p>
                {status !== 'sharing' && (
                  <button
                    className="xpert-button xpert-button-quiet"
                    type="button"
                    disabled={busy}
                    onClick={() => void cancelTrustedHelp()}
                  >
                    {TRUSTED_COPY.cancelRequest}
                  </button>
                )}
              </>
            )}
            {assistedMode === 'legacy' && (
              <>
                <h2>{TRUSTED_COPY.helpFallbackTitle}</h2>
                <p>Votre proche saisira le code dans Xpert. Il expire dans 10 minutes.</p>
                {sessionCode && (status === 'waiting' || status === 'incoming') && (
                  <>
                    <output className="help-code" aria-label="Code de la session">
                      {sessionCode}
                    </output>
                    <p className="help-status">
                      {status === 'incoming'
                        ? 'Un proche demande à vous aider. Répondez à la confirmation.'
                        : 'En attente de votre proche…'}
                    </p>
                  </>
                )}
                {(status === 'idle' || status === 'stopped') && (
                  <button
                    className="xpert-button"
                    type="button"
                    onClick={() => startAssistedSession()}
                  >
                    {TRUSTED_COPY.createSessionCode}
                  </button>
                )}
              </>
            )}
            {status === 'connecting' && assistedMode === 'legacy' && (
              <p role="status">Création d’un code sécurisé…</p>
            )}
            {status === 'starting-share' && (
              <p role="status">Choisissez l’écran à partager dans la fenêtre qui s’affiche.</p>
            )}
            {status === 'sharing' && localStream && (
              <div className="help-video-stage">
                <video ref={localVideoRef} className="help-video" autoPlay muted playsInline />
                {pointer && (
                  <span
                    className="help-pointer"
                    aria-hidden="true"
                    style={{ left: `${pointer.x * 100}%`, top: `${pointer.y * 100}%` }}
                  />
                )}
              </div>
            )}
          </section>
        ) : (
          <section className="help-card" aria-live="polite">
            <h2>J’aide un proche</h2>
            {status !== 'watching' && (
              <form
                className="help-join-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  joinSession()
                }}
              >
                <label htmlFor="help-name">Votre prénom</label>
                <input
                  id="help-name"
                  autoComplete="given-name"
                  maxLength={60}
                  value={helperName}
                  onChange={(event) => setHelperName(event.target.value)}
                  disabled={['connecting', 'joining', 'waiting-consent'].includes(status)}
                />
                <label htmlFor="help-code">Code à six chiffres</label>
                <input
                  id="help-code"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={enteredCode}
                  onChange={(event) =>
                    setEnteredCode(event.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  disabled={['connecting', 'joining', 'waiting-consent'].includes(status)}
                />
                <button
                  className="xpert-button"
                  type="submit"
                  disabled={['connecting', 'joining', 'waiting-consent'].includes(status)}
                >
                  {status === 'connecting' || status === 'joining' ? 'Connexion…' : 'Se connecter'}
                </button>
              </form>
            )}
            {status === 'waiting-consent' && (
              <p role="status">En attente de l’accord de votre proche…</p>
            )}
            {status === 'watching' && (
              <>
                <p>Cliquez sur l’image pour montrer où cliquer. Vous ne contrôlez pas la souris.</p>
                <div className="help-video-stage">
                  <video
                    ref={remoteVideoRef}
                    className="help-video help-video-clickable"
                    autoPlay
                    playsInline
                    onClick={showPointer}
                    aria-label="Écran partagé par votre proche"
                  />
                </div>
                <button
                  className="xpert-button help-end-button"
                  type="button"
                  onClick={stopSession}
                >
                  Terminer l’aide
                </button>
              </>
            )}
          </section>
        )}

        {statusMessage && (
          <p className="help-status" role="status">
            {statusMessage}
          </p>
        )}
        {error && (
          <div className="help-error" role="alert">
            <p>{error}</p>
            {role === 'assisted' && (
              <button
                className="xpert-button xpert-button-quiet"
                type="button"
                onClick={onOpenTrustedContacts}
              >
                {TRUSTED_COPY.openContacts}
              </button>
            )}
            {role === 'assisted' && assistedMode === 'requesting' && (
              <button
                className="xpert-button xpert-button-quiet"
                type="button"
                onClick={() => {
                  setError(null)
                  setAssistedMode('legacy')
                  setStatus('idle')
                }}
              >
                {TRUSTED_COPY.helpFallback}
              </button>
            )}
            {status === 'error' && (
              <button
                className="xpert-button xpert-button-quiet"
                type="button"
                onClick={() => {
                  setError(null)
                  setStatus('idle')
                }}
              >
                Réessayer
              </button>
            )}
          </div>
        )}
      </section>
    </>
  )
}

export default HelpPanel
