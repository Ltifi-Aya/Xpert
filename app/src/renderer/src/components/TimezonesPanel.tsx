import { useEffect, useState } from 'react'
import {
  COMMON_CLIENT_CITIES,
  formatTimeInZone,
  getLocalTimeZone,
  resolveLocalTime,
  type ClientCity,
  type MissionToolsData,
  type SavedMeetingReminder
} from '../../../shared/timezones'
import { TIMEZONES_COPY as copy } from '../copy/timezones'

function localDateValue(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function localTimeValue(): string {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

function TimezonesPanel(): React.JSX.Element {
  const [data, setData] = useState<MissionToolsData>({ clients: [], reminders: [] })
  const [now, setNow] = useState(0)
  const [loading, setLoading] = useState(true)
  const [savingCity, setSavingCity] = useState(false)
  const [cityName, setCityName] = useState('')
  const [timeZone, setTimeZone] = useState(COMMON_CLIENT_CITIES[0].timeZone)
  const [selectedTimeZone, setSelectedTimeZone] = useState(COMMON_CLIENT_CITIES[0].timeZone)
  const [date, setDate] = useState(localDateValue)
  const [time, setTime] = useState(localTimeValue)
  const [conversion, setConversion] = useState<{ instant: number; ambiguous: boolean } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showSteps, setShowSteps] = useState(false)

  useEffect(() => {
    let active = true
    const initialTimer = window.setTimeout(() => setNow(Date.now()), 0)
    void window.api
      .getMissionToolsData()
      .then((result) => {
        if (active) {
          setData(result)
          if (result.clients.length > 0) {
            setSelectedTimeZone(result.clients[0].timeZone)
          }
        }
      })
      .catch((caughtError: unknown) => {
        console.error(caughtError)
        if (active) {
          setError(
            caughtError instanceof Error && caughtError.message
              ? caughtError.message
              : copy.citySaveFailed
          )
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => {
      active = false
      window.clearTimeout(initialTimer)
      window.clearInterval(timer)
    }
  }, [])

  const saveCities = async (clients: ClientCity[]): Promise<boolean> => {
    setError(null)
    try {
      await window.api.saveClientCities(clients)
      setData((current) => ({ ...current, clients }))
      return true
    } catch (caughtError) {
      console.error(caughtError)
      setError(
        caughtError instanceof Error && caughtError.message
          ? caughtError.message
          : copy.citySaveFailed
      )
      return false
    }
  }

  const addCity = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    const name = cityName.trim()
    const zone = timeZone.trim()
    if (!name || name.length > 80 || !zone || zone.length > 100) {
      setError(copy.invalidCity)
      return
    }
    try {
      new Intl.DateTimeFormat('fr-FR', { timeZone: zone })
    } catch {
      setError(copy.invalidCity)
      return
    }
    if (
      data.clients.some(
        (city) =>
          city.name.toLocaleLowerCase() === name.toLocaleLowerCase() && city.timeZone === zone
      )
    ) {
      setError(copy.duplicateCity)
      return
    }
    setSavingCity(true)
    const saved = await saveCities([...data.clients, { name, timeZone: zone }])
    if (saved) {
      setSelectedTimeZone(zone)
      setCityName('')
    }
    setSavingCity(false)
  }

  const removeCity = async (city: ClientCity): Promise<void> => {
    await saveCities(
      data.clients.filter(
        (candidate) => candidate.name !== city.name || candidate.timeZone !== city.timeZone
      )
    )
  }

  const convertTime = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    setError(null)
    try {
      setConversion(resolveLocalTime(date, time, selectedTimeZone))
    } catch (caughtError) {
      console.error(caughtError)
      setConversion(null)
      setError(
        caughtError instanceof Error && caughtError.message
          ? caughtError.message
          : copy.conversionFailed
      )
    }
  }

  const cancelReminder = async (reminder: SavedMeetingReminder): Promise<void> => {
    setError(null)
    try {
      await window.api.cancelMeetingReminder(reminder.id)
      setData((current) => ({
        ...current,
        reminders: current.reminders.filter(({ id }) => id !== reminder.id)
      }))
    } catch (caughtError) {
      console.error(caughtError)
      setError(copy.reminderError)
    }
  }

  const localTimeZone = getLocalTimeZone()

  return (
    <section className="workspace-page timezones-page">
      <header className="screen-heading">
        <h1>{copy.title}</h1>
        <p>{copy.description}</p>
        <p className="workspace-note">{copy.localOnly}</p>
        <div className="workspace-actions">
          <button
            className="xpert-button xpert-button-quiet"
            type="button"
            aria-expanded={showSteps}
            onClick={() => setShowSteps((shown) => !shown)}
          >
            {showSteps ? copy.hideSteps : copy.showMeHow}
          </button>
        </div>
        {showSteps && (
          <ol className="workspace-steps">
            {copy.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        )}
      </header>

      {error && (
        <p className="workspace-error" role="alert">
          {error}
        </p>
      )}

      <section className="workspace-card" aria-labelledby="client-cities-title">
        <h2 id="client-cities-title">{copy.clientsTitle}</h2>
        <p>{copy.clientsDescription}</p>
        <form className="timezone-city-form" onSubmit={(event) => void addCity(event)}>
          <label className="workspace-label" htmlFor="client-city-name">
            {copy.cityLabel}
          </label>
          <input
            id="client-city-name"
            autoComplete="off"
            list="common-client-cities"
            maxLength={80}
            placeholder={copy.cityPlaceholder}
            value={cityName}
            onChange={(event) => {
              const nextName = event.target.value
              setCityName(nextName)
              const suggestedCity = COMMON_CLIENT_CITIES.find(
                (city) => city.name.toLocaleLowerCase() === nextName.trim().toLocaleLowerCase()
              )
              if (suggestedCity) {
                setTimeZone(suggestedCity.timeZone)
              }
            }}
          />
          <datalist id="common-client-cities">
            {COMMON_CLIENT_CITIES.map((city) => (
              <option key={city.timeZone} value={city.name} />
            ))}
          </datalist>
          <label className="workspace-label" htmlFor="client-city-timezone">
            {copy.timeZoneLabel}
          </label>
          <input
            id="client-city-timezone"
            autoComplete="off"
            list="common-client-timezones"
            maxLength={100}
            placeholder={copy.timeZonePlaceholder}
            value={timeZone}
            onChange={(event) => setTimeZone(event.target.value)}
          />
          <datalist id="common-client-timezones">
            {COMMON_CLIENT_CITIES.map((city) => (
              <option key={city.timeZone} value={city.timeZone} />
            ))}
          </datalist>
          <button className="xpert-button" type="submit" disabled={savingCity || loading}>
            {savingCity ? copy.addingCity : copy.addCity}
          </button>
        </form>

        {loading ? (
          <p role="status">{copy.addingCity}</p>
        ) : data.clients.length === 0 ? (
          <p>{copy.noCities}</p>
        ) : (
          <ul className="client-city-list">
            {data.clients.map((city) => {
              const hour = Number(
                new Intl.DateTimeFormat('en-GB', {
                  timeZone: city.timeZone,
                  hour: '2-digit',
                  hourCycle: 'h23'
                })
                  .formatToParts(new Date(now))
                  .find(({ type }) => type === 'hour')?.value ?? '0'
              )
              return (
                <li className="client-city-card" key={`${city.name}|${city.timeZone}`}>
                  <div>
                    <h3>{city.name}</h3>
                    <p className="client-city-clock">
                      <time dateTime={new Date(now).toISOString()}>
                        {new Intl.DateTimeFormat('fr-FR', {
                          hour: '2-digit',
                          minute: '2-digit',
                          timeZone: city.timeZone
                        }).format(new Date(now))}
                      </time>
                    </p>
                    <p>
                      {new Intl.DateTimeFormat('fr-FR', {
                        dateStyle: 'full',
                        timeZone: city.timeZone
                      }).format(new Date(now))}
                    </p>
                    <p>{city.timeZone}</p>
                    <span className="client-daylight">
                      {hour >= 6 && hour < 18 ? copy.cityDay : copy.cityNight}
                    </span>
                  </div>
                  <button
                    className="xpert-button xpert-button-quiet"
                    type="button"
                    onClick={() => void removeCity(city)}
                  >
                    {copy.removeCity(city.name)}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="workspace-card" aria-labelledby="timezone-convert-title">
        <h2 id="timezone-convert-title">{copy.conversionTitle}</h2>
        <p>{copy.conversionDescription}</p>
        {data.clients.length === 0 && <p className="workspace-note">{copy.conversionNoClients}</p>}
        <form className="timezone-convert-form" onSubmit={convertTime}>
          <label className="workspace-label" htmlFor="client-source-timezone">
            {copy.clientTimeZoneLabel}
          </label>
          <select
            id="client-source-timezone"
            value={selectedTimeZone}
            onChange={(event) => setSelectedTimeZone(event.target.value)}
          >
            {[...data.clients, ...COMMON_CLIENT_CITIES]
              .filter(
                (city, index, cities) =>
                  cities.findIndex((candidate) => candidate.timeZone === city.timeZone) === index
              )
              .map((city) => (
                <option key={city.timeZone} value={city.timeZone}>
                  {city.name} — {city.timeZone}
                </option>
              ))}
          </select>
          <div className="timezone-date-time">
            <div>
              <label className="workspace-label" htmlFor="client-local-date">
                {copy.dateLabel}
              </label>
              <input
                id="client-local-date"
                type="date"
                required
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </div>
            <div>
              <label className="workspace-label" htmlFor="client-local-time">
                {copy.timeLabel}
              </label>
              <input
                id="client-local-time"
                type="time"
                required
                value={time}
                onChange={(event) => setTime(event.target.value)}
              />
            </div>
          </div>
          <button className="xpert-button" type="submit">
            {copy.convert}
          </button>
        </form>
        {conversion && (
          <div className="timezone-conversion-result" role="status">
            <strong>{copy.resultLabel}</strong>
            <p>{formatTimeInZone(conversion.instant, localTimeZone)}</p>
            <p>{copy.localTimeZone(localTimeZone)}</p>
            {conversion.ambiguous && <p>{copy.conversionAmbiguous}</p>}
          </div>
        )}
      </section>

      <section className="workspace-card" aria-labelledby="timezone-reminders-title">
        <h2 id="timezone-reminders-title">{copy.remindersTitle}</h2>
        <p>{copy.reminderDescription}</p>
        {data.reminders.length === 0 ? (
          <p>{copy.noReminders}</p>
        ) : (
          <ul className="timezone-reminder-list">
            {data.reminders.map((reminder) => (
              <li key={reminder.id}>
                <p>{copy.reminderAt(formatTimeInZone(reminder.startsAt, localTimeZone))}</p>
                <button
                  className="xpert-button xpert-button-quiet"
                  type="button"
                  onClick={() => void cancelReminder(reminder)}
                >
                  {copy.cancelReminder}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  )
}

export default TimezonesPanel
