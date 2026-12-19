import { useState } from 'react'
import { HOME_COPY } from '../copy/home'
import { SPACE_NAVIGATION, type WorkspaceId } from '../copy/shell'

interface HomePageProps {
  onNavigate: (space: WorkspaceId) => void
  firstName: string
}

function HomePage({ onNavigate, firstName }: HomePageProps): React.JSX.Element {
  const [tipIndex, setTipIndex] = useState(0)

  const spaces = SPACE_NAVIGATION.filter((space) => space.id !== 'home')

  return (
    <div className="home-page">
      <header className="screen-heading home-heading">
        <h1>{firstName ? `Bonjour, ${firstName}` : HOME_COPY.greeting}</h1>
        <p>{HOME_COPY.prompt}</p>
      </header>

      <section className="space-grid" aria-label={HOME_COPY.prompt}>
        {spaces.map((space) => (
          <button
            className="space-card"
            data-space={space.id}
            key={space.id}
            type="button"
            onClick={() => onNavigate(space.id)}
          >
            <span className="space-card-title">{space.label}</span>
            <span className="space-card-description">{HOME_COPY.descriptions[space.id]}</span>
            <span className="space-card-status">{HOME_COPY.status[space.id]}</span>
          </button>
        ))}
      </section>

      <section className="daily-tip" aria-labelledby="daily-tip-title">
        <div>
          <h2 id="daily-tip-title">{HOME_COPY.tipTitle}</h2>
          <p aria-live="polite">{HOME_COPY.tips[tipIndex]}</p>
        </div>
        <button
          className="daily-tip-next"
          type="button"
          onClick={() => setTipIndex((current) => (current + 1) % HOME_COPY.tips.length)}
        >
          {HOME_COPY.nextTip}
        </button>
      </section>
    </div>
  )
}

export default HomePage
