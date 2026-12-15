import { useCallback, useEffect, useRef, useState } from 'react'
import { MEETINGS_COPY } from '../copy/meetings'
import { MEETING_SERVICES, parseMeetingInvitation } from '../../../shared/meetings'
import { formatTimeInZone, getLocalTimeZone, parseMeetingTime } from '../../../shared/timezones'
import {
  getNetworkQuality,
  type MeetingReadiness,
  type MeetingSetting
} from '../../../shared/meeting-readiness'

type ReadinessItem = {
  id: 'internet' | 'microphone' | 'camera' | 'battery' | 'update'
  ready: boolean
  detail: string
  setting: MeetingSetting | null
}

interface MeetingsPanelProps {
  reminderLink: string | null
  reminderCheckKey: number
}

function MeetingsPanel({ reminderLink, reminderCheckKey }: MeetingsPanelProps): React.JSX.Element {
  const [invitation, setInvitation] = useState('')
  const [showSteps, setShowSteps] = useState(false)
  const [opening, setOpening] = useState(false)
  const [openMessage, setOpenMessage] = useState<string | null>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [deviceError, setDeviceError] = useState<string | null>(null)
  const [deviceStarting, setDeviceStarting] = useState(false)
  const [microphoneLevel, setMicrophoneLevel] = useState(0)
  const [readiness, setReadiness] = useState<MeetingReadiness | null>(null)
  const [checkingReadiness, setCheckingReadiness] = useState(false)
  const [readinessError, setReadinessError] = useState<string | null>(null)
  const [readinessActionError, setReadinessActionError] = useState<string | null>(null)
  const [expandedReadiness, setExpandedReadiness] = useState<string | null>(null)
  const [schedulingReminder, setSchedulingReminder] = useState(false)
  const [reminderMessage, setReminderMessage] = useState<string | null>(null)
  const [now, setNow] = useState(0)
  const videoRef = useRef<HTMLVideoElement>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const mountedRef = useRef(false)
  const match = parseMeetingInvitation(invitation)
  const meetingTime = parseMeetingTime(invitation)

  useEffect(() => {
    mountedRef.current = true
    const initialTimer = window.setTimeout(() => setNow(Date.now()), 0)
    const clockTimer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => {
      mountedRef.current = false
      window.clearTimeout(initialTimer)
      window.clearInterval(clockTimer)
    }
  }, [])

  useEffect(() => {
    if (!stream) {
      return
    }
    const video = videoRef.current
    if (video) {
      video.srcObject = stream
    }

    const audioContext = audioContextRef.current ?? new AudioContext()
    audioContextRef.current = audioContext
    const analyser = audioContext.createAnalyser()
    analyser.fftSize = 256
    audioContext.createMediaStreamSource(stream).connect(analyser)
    const samples = new Uint8Array(analyser.fftSize)
    let frame = 0
    const measure = (): void => {
      analyser.getByteTimeDomainData(samples)
      const sum = samples.reduce((total, sample) => total + (sample - 128) ** 2, 0)
      setMicrophoneLevel(Math.min(100, Math.round(Math.sqrt(sum / samples.length) * 2.5)))
      frame = requestAnimationFrame(measure)
    }
    frame = requestAnimationFrame(measure)

    return () => {
      cancelAnimationFrame(frame)
      stream.getTracks().forEach((track) => track.stop())
      void audioContext.close()
      if (audioContextRef.current === audioContext) {
        audioContextRef.current = null
      }
      if (video) {
        video.srcObject = null
      }
    }
  }, [stream])

  const startDeviceTest = async (): Promise<void> => {
    setDeviceError(null)
    setMicrophoneLevel(0)
    setDeviceStarting(true)
    try {
      const audioContext = new AudioContext()
      audioContextRef.current = audioContext
      await audioContext.resume()
      if (!mountedRef.current) {
        await audioContext.close()
        audioContextRef.current = null
        return
      }
      const nextStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true })
      if (!mountedRef.current) {
        nextStream.getTracks().forEach((track) => track.stop())
        await audioContext.close()
        return
      }
      setStream(nextStream)
    } catch (error) {
      console.error(error)
      const audioContext = audioContextRef.current
      audioContextRef.current = null
      if (audioContext && audioContext.state !== 'closed') {
        await audioContext.close()
      }
      if (mountedRef.current) {
        setDeviceError(MEETINGS_COPY.deviceUnavailable)
      }
    } finally {
      if (mountedRef.current) {
        setDeviceStarting(false)
      }
    }
  }

  const openMeeting = async (): Promise<void> => {
    if (!match.url || !match.service || !match.secure) {
      return
    }
    setOpening(true)
    setOpenMessage(null)
    try {
      const opened = await window.api.openMeeting(match.url)
      setOpenMessage(opened ? MEETINGS_COPY.opened : MEETINGS_COPY.cancelled)
    } catch {
      setOpenMessage(MEETINGS_COPY.openFailed)
    } finally {
      setOpening(false)
    }
  }

  const checkReadiness = useCallback(async (): Promise<void> => {
    setCheckingReadiness(true)
    setReadinessError(null)
    setReadinessActionError(null)
    try {
      setReadiness(await window.api.checkMeetingReadiness())
    } catch (error) {
      console.error(error)
      setReadinessError(
        error instanceof Error && error.message ? error.message : MEETINGS_COPY.readinessFailed
      )
    } finally {
      setCheckingReadiness(false)
    }
  }, [])

  useEffect(() => {
    if (reminderCheckKey === 0 || reminderLink === null) {
      return
    }
    const timer = window.setTimeout(() => {
      setInvitation(reminderLink)
      void checkReadiness()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [checkReadiness, reminderCheckKey, reminderLink])

  const openSetting = async (setting: MeetingSetting): Promise<void> => {
    setReadinessActionError(null)
    try {
      await window.api.openMeetingSetting(setting)
    } catch (error) {
      console.error(error)
      setReadinessActionError(MEETINGS_COPY.settingFailed)
    }
  }

  const scheduleReminder = async (): Promise<void> => {
    if (!match.url || !match.secure || !meetingTime) {
      return
    }
    setSchedulingReminder(true)
    setReminderMessage(null)
    try {
      await window.api.scheduleMeetingReminder({
        startsAt: meetingTime.instant,
        url: match.url
      })
      setReminderMessage(MEETINGS_COPY.meetingReminderScheduled)
    } catch (error) {
      console.error(error)
      setReminderMessage(
        error instanceof Error && error.message ? error.message : MEETINGS_COPY.readinessFailed
      )
    } finally {
      setSchedulingReminder(false)
    }
  }

  const readinessItems: ReadinessItem[] = readiness
    ? [
        {
          id: 'internet',
          ready:
            getNetworkQuality(readiness.internetAvailable, readiness.networkSpeedMbps) === 'good' ||
            getNetworkQuality(readiness.internetAvailable, readiness.networkSpeedMbps) === 'fair',
          detail: `${MEETINGS_COPY.networkQuality[getNetworkQuality(readiness.internetAvailable, readiness.networkSpeedMbps)]}${readiness.networkSpeedMbps === null ? '' : ` — ${MEETINGS_COPY.networkSpeed(readiness.networkSpeedMbps)}`}`,
          setting: 'network'
        },
        {
          id: 'microphone',
          ready: readiness.microphoneAvailable,
          detail: readiness.microphoneAvailable
            ? MEETINGS_COPY.readinessOk
            : MEETINGS_COPY.noMicrophone,
          setting: 'microphone'
        },
        {
          id: 'camera',
          ready: readiness.cameraAvailable,
          detail: readiness.cameraAvailable ? MEETINGS_COPY.readinessOk : MEETINGS_COPY.noCamera,
          setting: 'camera'
        },
        {
          id: 'battery',
          ready:
            !readiness.batteryPresent ||
            (readiness.batteryPercent !== null &&
              readiness.batteryPercent > 20 &&
              readiness.charging === true),
          detail: !readiness.batteryPresent
            ? MEETINGS_COPY.noBattery
            : [
                readiness.batteryPercent === null
                  ? MEETINGS_COPY.chargingUnknown
                  : MEETINGS_COPY.batteryStatus(readiness.batteryPercent),
                readiness.charging === true
                  ? MEETINGS_COPY.charging
                  : readiness.charging === false
                    ? MEETINGS_COPY.notCharging
                    : MEETINGS_COPY.chargingUnknown
              ].join(' — '),
          setting: 'power'
        },
        {
          id: 'update',
          ready: !readiness.updateRestartPending,
          detail: readiness.updateRestartPending
            ? MEETINGS_COPY.pendingRestart
            : MEETINGS_COPY.noPendingRestart,
          setting: 'update'
        }
      ]
    : []

  return (
    <section className="workspace-page meetings-page">
      <header className="screen-heading">
        <h1>{MEETINGS_COPY.title}</h1>
        <p>{MEETINGS_COPY.description}</p>
      </header>

      <section className="workspace-card" aria-labelledby="invitation-title">
        <h2 id="invitation-title">Votre invitation</h2>
        <label className="workspace-label" htmlFor="meeting-invitation">
          {MEETINGS_COPY.invitationLabel}
        </label>
        <textarea
          id="meeting-invitation"
          rows={5}
          value={invitation}
          placeholder={MEETINGS_COPY.invitationPlaceholder}
          onChange={(event) => {
            setInvitation(event.target.value)
            setOpenMessage(null)
          }}
        />
        {invitation.trim() && (
          <p
            className={match.service && match.secure ? 'workspace-status' : 'workspace-warning'}
            role="status"
          >
            {match.service && match.secure
              ? MEETINGS_COPY.foundService(match.service)
              : match.service
                ? MEETINGS_COPY.insecureLink
                : match.url
                  ? MEETINGS_COPY.unknownLink
                  : MEETINGS_COPY.notFound}
          </p>
        )}
        {invitation.trim() &&
          (meetingTime ? (
            <p className="workspace-status" role="status">
              {MEETINGS_COPY.meetingTimeConverted(
                formatTimeInZone(meetingTime.instant, getLocalTimeZone()),
                getLocalTimeZone()
              )}
            </p>
          ) : (
            <p className="workspace-note">{MEETINGS_COPY.timeNotRecognized}</p>
          ))}
        <div className="workspace-actions">
          <button
            className="xpert-button"
            type="button"
            disabled={!match.service || !match.url || !match.secure || opening}
            onClick={() => void openMeeting()}
          >
            {opening ? MEETINGS_COPY.opening : MEETINGS_COPY.doItForMe}
          </button>
          <button
            className="xpert-button xpert-button-quiet"
            type="button"
            disabled={!match.service}
            aria-expanded={showSteps}
            onClick={() => setShowSteps((shown) => !shown)}
          >
            {showSteps ? MEETINGS_COPY.hideSteps : MEETINGS_COPY.showMeHow}
          </button>
        </div>
        {meetingTime && (
          <>
            <p className="workspace-note">{MEETINGS_COPY.reminderLinkDescription}</p>
            <div className="workspace-actions">
              <button
                className="xpert-button xpert-button-quiet"
                type="button"
                disabled={
                  !match.url ||
                  !match.secure ||
                  schedulingReminder ||
                  meetingTime.instant <= now + 15 * 60 * 1000
                }
                onClick={() => void scheduleReminder()}
              >
                {schedulingReminder
                  ? MEETINGS_COPY.schedulingReminder
                  : MEETINGS_COPY.scheduleReminder}
              </button>
            </div>
            {meetingTime.instant <= now + 15 * 60 * 1000 && (
              <p className="workspace-warning">{MEETINGS_COPY.meetingReminderTooSoon}</p>
            )}
            {reminderMessage && (
              <p
                className={
                  reminderMessage === MEETINGS_COPY.meetingReminderScheduled
                    ? 'workspace-status'
                    : 'workspace-error'
                }
                role={
                  reminderMessage === MEETINGS_COPY.meetingReminderScheduled ? 'status' : 'alert'
                }
              >
                {reminderMessage}
              </p>
            )}
          </>
        )}
        {openMessage && (
          <p className="workspace-status" role="status">
            {openMessage}
          </p>
        )}
        {showSteps && match.service && (
          <ol className="workspace-steps">
            {MEETINGS_COPY.howTo[match.service].map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        )}
      </section>

      <section className="workspace-card" aria-labelledby="readiness-title">
        <h2 id="readiness-title">{MEETINGS_COPY.readinessTitle}</h2>
        <p>{MEETINGS_COPY.readinessDescription}</p>
        <div className="workspace-actions">
          <button
            className="xpert-button"
            type="button"
            disabled={checkingReadiness}
            onClick={() => void checkReadiness()}
          >
            {checkingReadiness ? MEETINGS_COPY.checkingReadiness : MEETINGS_COPY.checkReadiness}
          </button>
        </div>
        {readinessError && (
          <p className="workspace-error" role="alert">
            {readinessError}
          </p>
        )}
        {readiness && (
          <>
            {readinessItems.every((item) => item.ready) && (
              <p className="workspace-status" role="status">
                {MEETINGS_COPY.readinessPass}
              </p>
            )}
            <ul className="readiness-list" aria-label={MEETINGS_COPY.readinessTitle}>
              {readinessItems.map((item) => {
                const setting = item.setting
                return (
                  <li
                    className={
                      item.ready
                        ? 'readiness-item readiness-item-ready'
                        : 'readiness-item readiness-item-warning'
                    }
                    key={item.id}
                  >
                    <div className="readiness-item-heading">
                      <span aria-hidden="true">{item.ready ? '✓' : '!'}</span>
                      <strong>{MEETINGS_COPY.readinessItems[item.id]}</strong>
                      <span>
                        {item.ready ? MEETINGS_COPY.readinessOk : MEETINGS_COPY.readinessWarning}
                      </span>
                    </div>
                    <p>{item.detail}</p>
                    {!item.ready && (
                      <>
                        {setting && (
                          <button
                            className="xpert-button xpert-button-quiet"
                            type="button"
                            onClick={() => void openSetting(setting)}
                          >
                            {MEETINGS_COPY.openSettings}
                          </button>
                        )}
                        <button
                          className="xpert-button xpert-button-quiet"
                          type="button"
                          aria-expanded={expandedReadiness === item.id}
                          onClick={() =>
                            setExpandedReadiness((current) =>
                              current === item.id ? null : item.id
                            )
                          }
                        >
                          {expandedReadiness === item.id
                            ? MEETINGS_COPY.hideReadinessSteps
                            : MEETINGS_COPY.showReadinessSteps}
                        </button>
                        {expandedReadiness === item.id && (
                          <ol className="workspace-steps">
                            {MEETINGS_COPY.readinessSteps[item.id].map((step) => (
                              <li key={step}>{step}</li>
                            ))}
                          </ol>
                        )}
                      </>
                    )}
                  </li>
                )
              })}
            </ul>
          </>
        )}
        {readinessActionError && (
          <p className="workspace-error" role="alert">
            {readinessActionError}
          </p>
        )}
      </section>

      <section className="workspace-card" aria-labelledby="device-test-title">
        <h2 id="device-test-title">{MEETINGS_COPY.deviceTitle}</h2>
        <p>{MEETINGS_COPY.deviceDescription}</p>
        <p className="workspace-note">{MEETINGS_COPY.localOnly}</p>
        <div className="workspace-actions">
          <button
            className="xpert-button"
            type="button"
            onClick={() => {
              if (stream) {
                setStream(null)
                setMicrophoneLevel(0)
              } else {
                void startDeviceTest()
              }
            }}
            disabled={deviceStarting}
          >
            {deviceStarting
              ? MEETINGS_COPY.startingDeviceTest
              : stream
                ? MEETINGS_COPY.stopDeviceTest
                : MEETINGS_COPY.startDeviceTest}
          </button>
        </div>
        {deviceError && (
          <p className="workspace-error" role="alert">
            {deviceError}
          </p>
        )}
        {stream && (
          <div className="device-preview-grid">
            <div>
              <h3>{MEETINGS_COPY.cameraLabel}</h3>
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                aria-label={MEETINGS_COPY.cameraLabel}
              />
            </div>
            <div>
              <label htmlFor="microphone-level">{MEETINGS_COPY.microphoneLabel}</label>
              <progress id="microphone-level" max="100" value={microphoneLevel} />
            </div>
          </div>
        )}
      </section>

      <section className="workspace-card" aria-labelledby="meeting-controls-title">
        <h2 id="meeting-controls-title">{MEETINGS_COPY.controlsTitle}</h2>
        <p>{MEETINGS_COPY.controlsNote}</p>
        <div className="workspace-reference-grid">
          {MEETING_SERVICES.filter(
            (service, index, services) =>
              services.findIndex((candidate) => candidate.name === service.name) === index
          ).map(({ name }) => (
            <article key={name}>
              <h3>{name}</h3>
              <ul>
                {MEETINGS_COPY.controls[name].map((item) => (
                  <li key={item.title}>
                    <strong>{item.title}</strong>
                    <p>{item.text}</p>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
    </section>
  )
}

export default MeetingsPanel
