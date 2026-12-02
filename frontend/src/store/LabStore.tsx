import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { writeCart } from '@/lib/cart'
import { cartLines as toLines, type CartLine } from '@/lib/format'
import { MAX_COMPARE } from '@/lib/search'
import { catalogQuery } from '@/queries'

// Client-side state only: what is in the cart and the compare tray.
// Everything about tests, prices and settings comes from the Frappe catalogue query.
interface LabStore {
  cart: string[]
  cartLines: CartLine[]
  inCart: (id: string) => boolean
  toggleCart: (id: string) => void
  clearCart: () => void
  compare: string[]
  toggleCompare: (id: string) => void
  clearCompare: () => void
}

const LabContext = createContext<LabStore | null>(null)

export function LabProvider({ initialCart, children }: { initialCart: string[]; children: ReactNode }) {
  const { data: catalog } = useSuspenseQuery(catalogQuery)
  const [cart, setCart] = useState(initialCart)
  const [compare, setCompare] = useState<string[]>([])

  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    writeCart(cart)
  }, [cart])

  const cartLines = useMemo(() => toLines(cart, catalog.tests, catalog.packages), [cart, catalog])

  const listed = useMemo(() => cartLines.map((l) => l.id), [cartLines]) // drops anything no longer listed in Frappe
  const value: LabStore = {
    cart: listed,
    cartLines,
    inCart: (id) => listed.includes(id),
    toggleCart: useCallback((id: string) => setCart((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id])), []),
    clearCart: useCallback(() => setCart([]), []),
    compare,
    toggleCompare: useCallback(
      (id: string) => setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id].slice(-MAX_COMPARE))),
      [],
    ),
    clearCompare: useCallback(() => setCompare([]), []),
  }
  return <LabContext.Provider value={value}>{children}</LabContext.Provider>
}

export function useLab() {
  const ctx = useContext(LabContext)
  if (!ctx) throw new Error('useLab must be used inside <LabProvider>')
  return ctx
}

/** Catalogue data from Frappe (already loaded by the root route). */
export function useCatalog() {
  return useSuspenseQuery(catalogQuery).data
}

export function useSettings() {
  return useCatalog().settings
}
