import { useEffect, useRef, useState } from 'react'

type Role = 'assisted' | 'helper'
type Status =
  | 'idle'
  | 'connecting'
  | 'waiting'
  | 'incoming'
  | 'starting-share'
  | 'joining'
  | 'waiting-consent'
  | 'sharing'
  | 'watching'
  | 'stopped'
  | 'error'
type Pointer = { x: number; y: number } | null

const SIGNALING_URL = 'ws://127.0.0.1:8000/ws/help'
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

function HelpPanel({ active }: { active: boolean }): React.JSX.Element {
  const [role, setRole] = useState<Role>('assisted')
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState<string | null>(null)
  const [sessionCode, setSessionCode] = useState<string | null>(null)
  const [helperName, setHelperName] = useState('')
  const [enteredCode, setEnteredCode] = useState('')
  const [pointer, setPointer] = useState<Pointer>(null)
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null)
  const socketRef = useRef<WebSocket | null>(null)
  const peerRef = useRef<RTCPeerConnection | null>(null)
  const localStreamRef = useRef<MediaStream | null>(null)
  const dataChannelRef = useRef<RTCDataChannel | null>(null)
  const localVideoRef = useRef<HTMLVideoElement>(null)
  const remoteVideoRef = useRef<HTMLVideoElement>(null)
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([])
  const expectedCloseRef = useRef(false)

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
    cleanup(false)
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
        setError('Vous avez refusé le partage d’écran.')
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
      if (role === 'assisted') {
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

  const openSocket = (onOpen: (socket: WebSocket) => void): void => {
    setError(null)
    setStatus('connecting')
    expectedCloseRef.current = false
    let socket: WebSocket
    try {
      socket = new WebSocket(SIGNALING_URL)
    } catch (socketError) {
      console.error(socketError)
      fail('Impossible de joindre le serveur d’aide. Vérifiez que le backend local est lancé.')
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
        fail('Impossible de joindre le serveur d’aide. Vérifiez que le backend local est lancé.')
      }
    }
    socket.onclose = () => {
      if (!expectedCloseRef.current && socketRef.current === socket) {
        fail('La connexion avec votre proche a été interrompue.')
      }
    }
  }

  const startAssistedSession = (): void => {
    setSessionCode(null)
    openSocket((socket) => send(socket, { type: 'create', name: 'Votre proche' }))
  }
  const startAssistedSessionRef = useRef(startAssistedSession)

  const joinSession = (): void => {
    const code = enteredCode.trim()
    const name = helperName.trim()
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
    openSocket((socket) => send(socket, { type: 'join', code, name }))
    setStatus('joining')
  }

  const stopSession = (): void => {
    cleanup(true)
    setSessionCode(null)
    setError(null)
    setStatus('stopped')
  }

  const switchRole = (nextRole: Role): void => {
    if (nextRole === role) {
      return
    }
    if (socketRef.current) {
      cleanup(true)
    }
    setRole(nextRole)
    setSessionCode(null)
    setError(null)
    setStatus('idle')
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
    startAssistedSessionRef.current = startAssistedSession
  })

  useEffect(() => {
    if (active && role === 'assisted' && status === 'idle') {
      const timer = window.setTimeout(() => startAssistedSessionRef.current(), 0)
      return () => window.clearTimeout(timer)
    }
    return undefined
  }, [active, role, status])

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

        <div className="help-role-switch" role="group" aria-label="Choisir le type d’aide">
          <button
            type="button"
            aria-pressed={role === 'assisted'}
            onClick={() => switchRole('assisted')}
          >
            J’ai besoin d’aide
          </button>
          <button
            type="button"
            aria-pressed={role === 'helper'}
            onClick={() => switchRole('helper')}
          >
            J’aide un proche
          </button>
        </div>

        {role === 'assisted' ? (
          <section className="help-card" aria-live="polite">
            <h2>Demander à un proche</h2>
            {sessionCode && (status === 'waiting' || status === 'incoming') && (
              <>
                <p>Donnez ce code à votre proche par téléphone. Il expire dans 10 minutes.</p>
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
            {status === 'connecting' && <p role="status">Création d’un code sécurisé…</p>}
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
            {status === 'stopped' && (
              <button className="xpert-button" type="button" onClick={startAssistedSession}>
                Créer un nouveau code
              </button>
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

        {error && (
          <div className="help-error" role="alert">
            <p>{error}</p>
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
