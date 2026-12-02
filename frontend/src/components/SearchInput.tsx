import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from './Icon'

/**
 * Live search field used on list pages (Find tests, Lab visits, Tests & prices):
 * icon, spinner while results refresh, a count of what matched, and a clear button.
 * `onChange` fires as you type (debounced by `delay` ms); Esc clears the field.
 */
export function SearchInput({
  value,
  onChange,
  placeholder,
  label,
  busy = false,
  count,
  delay = 250,
  size = 'md',
  className = '',
}: {
  value: string
  onChange: (v: string) => void
  placeholder: string
  label: string
  busy?: boolean
  count?: ReactNode
  delay?: number
  size?: 'md' | 'lg'
  className?: string
}) {
  const [text, setText] = useState(value)
  const ref = useRef<HTMLInputElement>(null)
  const last = useRef(value)

  // Follow outside changes (e.g. a condition chip or "Reset") without fighting the user's typing.
  useEffect(() => {
    if (value !== last.current) {
      last.current = value
      setText(value)
    }
  }, [value])

  useEffect(() => {
    if (text.trim() === last.current.trim()) return
    const id = setTimeout(() => {
      last.current = text.trim()
      onChange(text.trim())
    }, delay)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, delay])

  const clear = () => {
    setText('')
    last.current = ''
    onChange('')
    ref.current?.focus()
  }

  return (
    <div className={`search-input search-input-${size} ${className}`}>
      <Icon name="search" size={size === 'lg' ? 19 : 17} />
      <input
        ref={ref}
        type="search"
        value={text}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && text) {
            e.preventDefault()
            e.stopPropagation()
            clear()
          }
          if (e.key === 'Enter') {
            last.current = text.trim()
            onChange(text.trim())
          }
        }}
      />
      {busy ? <span className="spinner search-input-spinner" aria-label="Updating" /> : count != null && text && <span className="search-input-count">{count}</span>}
      {text && (
        <button type="button" className="search-input-clear" aria-label="Clear search" onClick={clear}>
          <Icon name="x" size={15} strokeWidth={2} />
        </button>
      )}
    </div>
  )
}
