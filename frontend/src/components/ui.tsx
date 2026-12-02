import { useCallback, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { fastLabel, priceBits } from '@/lib/format'
import { useCatalog, useLab, useSettings } from '@/store/LabStore'
import { Alert, useToast } from './feedback'
import { Icon } from './Icon'

export function FastTag({ hours, className = '' }: { hours: number; className?: string }) {
  return <span className={`tag ${hours ? 'tag-fast' : 'tag-nofast'} ${className}`}>{fastLabel(hours)}</span>
}

type AddSize = 'sm' | 'md' | 'lg'

/**
 * Add/remove a test or package and say so in a toast: "View cart" after adding,
 * "Undo" after removing.
 */
export function useCartToggle() {
  const { inCart, toggleCart } = useLab()
  const { tests, packages } = useCatalog()
  const toast = useToast()
  const navigate = useNavigate()
  return useCallback(
    (id: string) => {
      const name = tests.find((t) => t.id === id)?.name ?? packages.find((p) => p.id === id)?.name ?? 'Test'
      const adding = !inCart(id)
      toggleCart(id)
      if (adding)
        toast.success(`${name} added to cart`, { action: { label: 'View cart', onClick: () => navigate({ to: '/cart', search: { step: 1 } }) } })
      else toast.info(`${name} removed from cart`, { action: { label: 'Undo', onClick: () => toggleCart(id) } })
    },
    [tests, packages, inCart, toggleCart, toast, navigate],
  )
}

/** Add / "In cart" toggle for a test or package id. */
export function AddButton({ id, size = 'md', long = false, className = '' }: { id: string; size?: AddSize; long?: boolean; className?: string }) {
  const { inCart } = useLab()
  const toggle = useCartToggle()
  const on = inCart(id)
  const label = long ? (on ? 'In cart · tap to remove' : 'Add to cart') : on ? 'In cart' : 'Add'
  return (
    <button type="button" className={`btn btn-add btn-${size} ${on ? 'is-in' : ''} ${className}`} aria-pressed={on} onClick={() => toggle(id)}>
      {label}
    </button>
  )
}

/** Price/MRP/discount labels, honouring the lab's "show discounts" setting. */
export function usePriceBits(mrp: number, price: number) {
  return priceBits(mrp, price, useSettings().showDiscounts)
}

/** Offer price with struck-through MRP (when discounted). */
export function Price({ mrp, price, size = 'md' }: { mrp: number; price: number; size?: 'sm' | 'md' | 'lg' }) {
  const p = usePriceBits(mrp, price)
  return (
    <div className="price-line">
      <span className={`price price-${size}`}>{p.priceFmt}</span>
      {p.mrpFmt && <s className="mrp">{p.mrpFmt}</s>}
    </div>
  )
}

export function Chip({ children, on = false, onClick }: { children: ReactNode; on?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`chip ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  )
}

export function Segmented<T extends string>({ options, value, onChange, className = '' }: { options: [T, string][]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={`seg ${className}`} role="group">
      {options.map(([k, l]) => (
        <button key={k} type="button" className={`seg-btn ${value === k ? 'is-on' : ''}`} aria-pressed={value === k} onClick={() => onChange(k)}>
          {l}
        </button>
      ))}
    </div>
  )
}

export function ChoiceCard({ title, sub, on, onClick, disabled = false }: { title: string; sub: string; on: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className={`choice-card ${on ? 'is-on' : ''}`} aria-pressed={on} disabled={disabled} onClick={onClick}>
      <span className="choice-title">{title}</span>
      <span className="choice-sub">{sub}</span>
    </button>
  )
}

/** Labelled form field. `error` marks the input invalid (via the wrapper) and shows the message under it. */
export function Field({ label, children, wide = false, hint, error }: { label: ReactNode; children: ReactNode; wide?: boolean; hint?: ReactNode; error?: string }) {
  return (
    <label className={`field ${wide ? 'field-wide' : ''} ${error ? 'is-invalid' : ''}`}>
      {label}
      {children}
      {error ? (
        <span className="field-error" role="alert">
          <Icon name="alertCircle" size={14} strokeWidth={2} />
          {error}
        </span>
      ) : (
        hint && <span className="field-hint">{hint}</span>
      )}
    </label>
  )
}

/** A failed request, shown as an error alert. `title` says what didn't happen. */
export function FormError({ error, title }: { error: unknown; title?: string }) {
  if (!error) return null
  return (
    <Alert tone="error" title={title}>
      {errorMessage(error)}
    </Alert>
  )
}

/** Turn a server-function / zod error into one readable sentence. */
export function errorMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error)
  try {
    const issues = JSON.parse(msg) // zod validation errors arrive as a JSON array
    if (Array.isArray(issues) && issues[0]?.message) return issues[0].message
  } catch {
    /* plain message */
  }
  return msg || 'Something went wrong. Please try again.'
}
