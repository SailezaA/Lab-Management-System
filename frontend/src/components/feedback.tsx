// Feedback system: toasts (brief "it worked / it failed" notes), inline alerts,
// modals and confirmation dialogs. One look for every message on the site.
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon, type IconName } from './Icon'

export type Tone = 'success' | 'error' | 'warning' | 'info'

const TONE_ICON: Record<Tone, IconName> = { success: 'checkCircle', error: 'alertCircle', warning: 'alertTriangle', info: 'info' }

/* ------------------------------------------------------------------ alerts */

/** Inline message inside a page or form. Errors are announced to screen readers. */
export function Alert({ tone = 'info', title, children, action, className = '' }: { tone?: Tone; title?: ReactNode; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={`alert alert-${tone} ${className}`} role={tone === 'error' ? 'alert' : 'status'}>
      <span className="alert-icon">
        <Icon name={TONE_ICON[tone]} size={18} strokeWidth={2} />
      </span>
      <div className="alert-body">
        {title && <div className="alert-title">{title}</div>}
        {children && <div className="alert-text">{children}</div>}
      </div>
      {action && <div className="alert-action">{action}</div>}
    </div>
  )
}

/* ------------------------------------------------------------------ toasts */

interface ToastInput {
  title: ReactNode
  description?: ReactNode
  action?: { label: string; onClick: () => void }
  /** ms; errors stay longer. */
  duration?: number
}
interface ToastItem extends ToastInput {
  id: number
  tone: Tone
  leaving?: boolean
}
type ToastApi = Record<Tone, (title: ReactNode, opts?: Omit<ToastInput, 'title'>) => void> & { dismiss: (id: number) => void }

const ToastContext = createContext<ToastApi | null>(null)
const MAX_TOASTS = 3

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const seq = useRef(0)

  const dismiss = useCallback((id: number) => {
    setItems((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)))
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 200)
  }, [])

  const push = useCallback((tone: Tone, title: ReactNode, opts: Omit<ToastInput, 'title'> = {}) => {
    const id = ++seq.current
    setItems((list) => [...list.filter((t) => !t.leaving), { id, tone, title, ...opts }].slice(-MAX_TOASTS))
  }, [])

  const api = useRef<ToastApi | null>(null)
  if (!api.current)
    api.current = {
      success: (t, o) => push('success', t, o),
      error: (t, o) => push('error', t, o),
      warning: (t, o) => push('warning', t, o),
      info: (t, o) => push('info', t, o),
      dismiss,
    }

  return (
    <ToastContext.Provider value={api.current}>
      {children}
      <Toaster items={items} onDismiss={dismiss} />
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}

function Toaster({ items, onDismiss }: { items: ToastItem[]; onDismiss: (id: number) => void }) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!mounted) return null
  return createPortal(
    <div className="toaster" aria-live="polite" aria-relevant="additions">
      {items.map((t) => (
        <Toast key={t.id} item={t} onDismiss={() => onDismiss(t.id)} />
      ))}
    </div>,
    document.body,
  )
}

function Toast({ item, onDismiss }: { item: ToastItem; onDismiss: () => void }) {
  const duration = item.duration ?? (item.tone === 'error' ? 7000 : 4500)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused || item.leaving) return
    const id = setTimeout(onDismiss, duration)
    return () => clearTimeout(id)
  }, [paused, item.leaving, duration, onDismiss])

  return (
    <div
      className={`toast toast-${item.tone} ${item.leaving ? 'is-leaving' : ''}`}
      role={item.tone === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <span className="toast-icon">
        <Icon name={TONE_ICON[item.tone]} size={18} strokeWidth={2} />
      </span>
      <div className="toast-body">
        <div className="toast-title">{item.title}</div>
        {item.description && <div className="toast-text">{item.description}</div>}
      </div>
      {item.action && (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            item.action!.onClick()
            onDismiss()
          }}
        >
          {item.action.label}
        </button>
      )}
      <button type="button" className="toast-close" aria-label="Dismiss" onClick={onDismiss}>
        <Icon name="x" size={15} strokeWidth={2} />
      </button>
    </div>
  )
}

/* ------------------------------------------------------------------ modal */

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Dialog over the page: Esc or a click outside closes it, focus stays inside while
 * open and returns to where it was afterwards. On phones it slides up as a sheet.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  icon,
  tone,
  size = 'md',
  children,
  footer,
  dismissible = true,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  icon?: IconName
  tone?: Tone | 'danger'
  size?: 'sm' | 'md' | 'lg'
  children?: ReactNode
  footer?: ReactNode
  dismissible?: boolean
}) {
  const panel = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const titleId = useId()
  const descId = useId()

  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    // Focus the first control (or the panel) once it is on screen.
    const first = panel.current?.querySelector<HTMLElement>('[data-autofocus]') ?? panel.current?.querySelector<HTMLElement>(FOCUSABLE)
    ;(first ?? panel.current)?.focus()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissible) {
        e.stopPropagation()
        closeRef.current()
      }
      if (e.key !== 'Tab' || !panel.current) return
      const nodes = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)]
      if (!nodes.length) return
      const [a, z] = [nodes[0], nodes[nodes.length - 1]]
      if (e.shiftKey && document.activeElement === a) {
        e.preventDefault()
        z.focus()
      } else if (!e.shiftKey && document.activeElement === z) {
        e.preventDefault()
        a.focus()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      document.body.style.overflow = overflow
      before?.focus?.()
    }
  }, [open, dismissible])

  if (!open || typeof document === 'undefined') return null
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => dismissible && e.target === e.currentTarget && onClose()}>
      <div
        ref={panel}
        className={`modal modal-${size} ${tone ? `modal-${tone}` : ''}`}
        role={tone === 'danger' ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
      >
        <div className="modal-head">
          {icon && (
            <span className="modal-icon">
              <Icon name={icon} size={22} strokeWidth={2} />
            </span>
          )}
          <div className="modal-titles">
            <h2 id={titleId} className="modal-title">
              {title}
            </h2>
            {description && (
              <p id={descId} className="modal-desc">
                {description}
              </p>
            )}
          </div>
          {dismissible && (
            <button type="button" className="modal-close" aria-label="Close" onClick={onClose}>
              <Icon name="x" size={18} strokeWidth={2} />
            </button>
          )}
        </div>
        {children && <div className="modal-body">{children}</div>}
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

/* ------------------------------------------------------------------ confirm */

interface ConfirmOptions {
  title: ReactNode
  message?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'danger' | 'default'
}
type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>
const ConfirmContext = createContext<ConfirmFn | null>(null)

/** `await confirm({...})` resolves true/false: a styled replacement for window.confirm. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null)
  const confirm = useCallback<ConfirmFn>((opts) => new Promise((resolve) => setState({ ...opts, resolve })), [])
  const close = (ok: boolean) => {
    state?.resolve(ok)
    setState(null)
  }
  const danger = state?.tone === 'danger'

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        open={!!state}
        onClose={() => close(false)}
        size="sm"
        tone={danger ? 'danger' : undefined}
        icon={danger ? 'alertTriangle' : 'info'}
        title={state?.title}
        description={state?.message}
        footer={
          <>
            <button type="button" className="btn btn-outline btn-md" data-autofocus onClick={() => close(false)}>
              {state?.cancelLabel ?? 'Cancel'}
            </button>
            <button type="button" className={`btn btn-md ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => close(true)}>
              {state?.confirmLabel ?? 'Confirm'}
            </button>
          </>
        }
      />
    </ConfirmContext.Provider>
  )
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext)
  if (!ctx) throw new Error('useConfirm must be used inside <ConfirmProvider>')
  return ctx
}
