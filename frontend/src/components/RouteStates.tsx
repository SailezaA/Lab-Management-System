import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { Icon, type IconName } from './Icon'
import { errorMessage } from './ui'

/** Full-page state: a glass panel with an icon, a heading, a line of help and actions. */
function StatePanel({ icon, tone, title, children, actions }: { icon: IconName; tone: 'error' | 'info'; title: string; children: React.ReactNode; actions: React.ReactNode }) {
  return (
    <div className="container page page-state">
      <div className={`state-panel state-${tone}`}>
        <span className="state-icon">
          <Icon name={icon} size={28} strokeWidth={2} />
        </span>
        <h1 className="display state-title">{title}</h1>
        <div className="state-text">{children}</div>
        <div className="btn-row state-actions">{actions}</div>
      </div>
    </div>
  )
}

export function NotFound() {
  return (
    <StatePanel
      icon="search"
      tone="info"
      title="We couldn't find that page"
      actions={
        <>
          <Link to="/tests" className="btn btn-primary btn-md">
            Browse all tests
          </Link>
          <Link to="/" className="btn btn-outline btn-md">
            Go to home
          </Link>
        </>
      }
    >
      The link may be old, or the test may no longer be offered online.
    </StatePanel>
  )
}

export function DefaultError({ error, reset }: ErrorComponentProps) {
  const router = useRouter()
  return (
    <StatePanel
      icon="alertTriangle"
      tone="error"
      title="This page didn't load"
      actions={
        <>
          <button
            type="button"
            className="btn btn-primary btn-md"
            onClick={() => {
              reset()
              router.invalidate()
            }}
          >
            Try again
          </button>
          <Link to="/" className="btn btn-outline btn-md">
            Go to home
          </Link>
        </>
      }
    >
      <p className="state-detail">{errorMessage(error)}</p>
      <p className="muted small">If this keeps happening, please call the lab.</p>
    </StatePanel>
  )
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="loading" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      {label}
    </div>
  )
}
