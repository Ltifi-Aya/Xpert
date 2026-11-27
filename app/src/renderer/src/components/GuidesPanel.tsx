import { useMemo, useState } from 'react'
import { GUIDES_COPY } from '../copy/guides'
import excel from '../data/guides/excel.json'
import outlook from '../data/guides/outlook.json'
import powerpoint from '../data/guides/powerpoint.json'
import teams from '../data/guides/teams.json'
import word from '../data/guides/word.json'

type SoftwareId = 'word' | 'excel' | 'powerpoint' | 'teams' | 'outlook'
type GuideTask = { id: string; title: string; steps: string[] }
type GuideFile = { name: string; tasks: GuideTask[] }

const softwareGuides: Record<SoftwareId, GuideFile> = {
  word,
  excel,
  powerpoint,
  teams,
  outlook
}

const softwareOrder: SoftwareId[] = ['word', 'excel', 'powerpoint', 'teams', 'outlook']

function GuidesPanel(): React.JSX.Element {
  const [selectedSoftware, setSelectedSoftware] = useState<SoftwareId>('word')
  const [search, setSearch] = useState('')
  const [expandedTask, setExpandedTask] = useState<string | null>(null)
  const [openingTask, setOpeningTask] = useState<string | null>(null)
  const [message, setMessage] = useState<{
    softwareId: SoftwareId
    taskId: string
    type: 'success' | 'error' | 'neutral'
    text: string
  } | null>(null)

  const visibleGuides = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('fr')
    return softwareOrder.flatMap((softwareId) => {
      if (!query && softwareId !== selectedSoftware) {
        return []
      }
      const guide = softwareGuides[softwareId]
      return guide.tasks
        .filter(
          (task) =>
            !query ||
            `${guide.name} ${task.title} ${task.steps.join(' ')}`
              .toLocaleLowerCase('fr')
              .includes(query)
        )
        .map((task) => ({ softwareId, softwareName: guide.name, task }))
    })
  }, [search, selectedSoftware])

  const openApplication = async (softwareId: SoftwareId, taskId: string): Promise<void> => {
    setOpeningTask(taskId)
    setMessage(null)
    try {
      const result = await window.api.openSoftware(softwareId)
      const name = softwareGuides[softwareId].name
      setMessage({
        softwareId,
        taskId,
        type: result === 'opened' ? 'success' : result === 'not-installed' ? 'error' : 'neutral',
        text:
          result === 'opened'
            ? GUIDES_COPY.openSucceeded(name)
            : result === 'not-installed'
              ? GUIDES_COPY.notInstalled(name)
              : GUIDES_COPY.cancelled
      })
    } catch (error) {
      console.error(error)
      setMessage({
        softwareId,
        taskId,
        type: 'error',
        text: GUIDES_COPY.openFailed(softwareGuides[softwareId].name)
      })
    } finally {
      setOpeningTask(null)
    }
  }

  return (
    <section className="workspace-page guides-page">
      <header className="screen-heading">
        <h1>{GUIDES_COPY.title}</h1>
        <p>{GUIDES_COPY.description}</p>
      </header>

      <section className="workspace-card" aria-labelledby="software-guides-title">
        <h2 id="software-guides-title">{GUIDES_COPY.applicationLabel}</h2>
        <nav className="software-tabs" aria-label={GUIDES_COPY.applicationLabel}>
          {softwareOrder.map((softwareId) => (
            <button
              key={softwareId}
              type="button"
              aria-pressed={selectedSoftware === softwareId}
              onClick={() => {
                setSelectedSoftware(softwareId)
                setExpandedTask(null)
                setMessage(null)
              }}
            >
              {softwareGuides[softwareId].name}
            </button>
          ))}
        </nav>

        <label className="workspace-label" htmlFor="guide-search">
          {GUIDES_COPY.searchLabel}
        </label>
        <input
          id="guide-search"
          type="search"
          value={search}
          placeholder={GUIDES_COPY.searchPlaceholder}
          onChange={(event) => {
            setSearch(event.target.value)
            setExpandedTask(null)
            setMessage(null)
          }}
        />

        <div className="guide-results" aria-live="polite">
          {visibleGuides.length === 0 && <p className="workspace-note">{GUIDES_COPY.noResults}</p>}
          {visibleGuides.map(({ softwareId, softwareName, task }) => (
            <article className="guide-task" key={`${softwareId}-${task.id}`}>
              <h3>{task.title}</h3>
              {search.trim() && <p className="guide-software-name">{softwareName}</p>}
              <div className="workspace-actions">
                <button
                  className="xpert-button"
                  type="button"
                  disabled={openingTask !== null}
                  onClick={() => void openApplication(softwareId, task.id)}
                >
                  {openingTask === task.id ? GUIDES_COPY.opening : GUIDES_COPY.doItForMe}
                </button>
                <button
                  className="xpert-button xpert-button-quiet"
                  type="button"
                  aria-expanded={expandedTask === task.id}
                  onClick={() =>
                    setExpandedTask((current) => (current === task.id ? null : task.id))
                  }
                >
                  {expandedTask === task.id ? GUIDES_COPY.hideSteps : GUIDES_COPY.showMeHow}
                </button>
              </div>
              {message?.softwareId === softwareId && message.taskId === task.id && (
                <p
                  className={
                    message.type === 'error'
                      ? 'workspace-error'
                      : message.type === 'success'
                        ? 'workspace-status'
                        : 'workspace-note'
                  }
                  role="status"
                >
                  {message.text}
                </p>
              )}
              {expandedTask === task.id && (
                <ol className="workspace-steps">
                  {task.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              )}
            </article>
          ))}
        </div>
      </section>

      <section className="workspace-card" aria-labelledby="software-tools-title">
        <h2 id="software-tools-title">{GUIDES_COPY.toolsTitle}</h2>
        <article className="tool-disclosure">
          <h3>{GUIDES_COPY.canva.name}</h3>
          <p>{GUIDES_COPY.canva.does}</p>
          <p>
            <strong>Tarifs :</strong> {GUIDES_COPY.canva.pricing}
          </p>
          <p>
            <strong>Documents :</strong> {GUIDES_COPY.canva.documents}
          </p>
        </article>
      </section>
    </section>
  )
}

export default GuidesPanel
