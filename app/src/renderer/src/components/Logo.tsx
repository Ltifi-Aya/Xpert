import { BRAND_COPY } from '../copy/brand'

function Logo(): React.JSX.Element {
  return (
    <div className="brand">
      <svg className="brand-mark" viewBox="0 0 40 40" aria-hidden="true">
        <path d="M8 7h8l4 7 4-7h8L24 20l8 13h-8l-4-7-4 7H8l8-13L8 7Z" fill="currentColor" />
        <circle cx="33" cy="8" r="3" fill="var(--color-accent)" />
      </svg>
      <span>{BRAND_COPY.name}</span>
    </div>
  )
}

export default Logo
