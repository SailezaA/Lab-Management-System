import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { fmt, hourLabel, isLabOpenNow, plural } from '@/lib/format'
import { useCatalog, useLab, useSettings } from '@/store/LabStore'
import { Icon } from './Icon'
import { SearchTrigger, useOpenSearch } from './SearchPalette'
import { useCartToggle, usePriceBits } from './ui'

type Menu = 'tests' | 'cart' | 'drawer' | null

const NAV = [
  { to: '/', label: 'Home' },
  { to: '/tests', label: 'Find tests', mega: true },
  { to: '/packages', label: 'Packages' },
  { to: '/reports', label: 'Reports' },
] as const

const isActive = (to: string, pathname: string) => (to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(to + '/'))

function useScrolledPast(px: number) {
  const [past, setPast] = useState(false)
  useEffect(() => {
    const onScroll = () => setPast(window.scrollY > px)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [px])
  return past
}

/** "Book a test": straight to the visit-time step if the cart has something in it. */
export function useBookVisit() {
  const navigate = useNavigate()
  const { cart } = useLab()
  return () => (cart.length ? navigate({ to: '/cart', search: { step: 2 } }) : navigate({ to: '/tests' }))
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const { cart } = useLab()
  const bookVisit = useBookVisit()
  const scrolled = useScrolledPast(40)
  const [menu, setMenu] = useState<Menu>(null)
  const openSearchPalette = useOpenSearch()

  useEffect(() => setMenu(null), [pathname])

  useEffect(() => {
    if (!menu) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menu])

  const closeMenu = () => setMenu(null)
  const closeHover = () => menu === 'tests' && setMenu(null)
  const toggle = (m: Menu) => setMenu((cur) => (cur === m ? null : m))
  const openSearch = () => {
    setMenu(null)
    openSearchPalette()
  }

  return (
    <div className="app">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      {/* Not sticky: only the bar below sticks, so the header never changes height while scrolling. */}
      <UtilityBar />
      <header className="site-header" onMouseLeave={closeHover}>
        {(menu === 'cart' || menu === 'drawer') && <div className="overlay" onClick={closeMenu} />}

        <div className={`topbar ${scrolled ? 'is-scrolled' : ''}`}>
          <div className="topbar-inner">
            <Link to="/" className="brand" onMouseEnter={closeHover} onClick={closeMenu}>
              <span className="brand-mark">
                <Icon name="flask" size={22} strokeWidth={2} />
              </span>
              <span className="brand-text">
                <span className="brand-name">Pathology Lab</span>
                <span className="brand-tag">Medical laboratory</span>
              </span>
            </Link>

            <nav className="main-nav wide-only" aria-label="Main">
              {NAV.map((n) => {
                const mega = 'mega' in n
                const on = isActive(n.to, pathname) || (mega && menu === 'tests')
                return (
                  <Link
                    key={n.to}
                    to={n.to}
                    className={`nav-link ${on ? 'is-on' : ''}`}
                    onClick={closeMenu}
                    onMouseEnter={() => (mega ? setMenu('tests') : closeHover())}
                  >
                    {n.label}
                    {mega && <span className="caret">▾</span>}
                  </Link>
                )
              })}
            </nav>

            {/* Looks like a field; opens the search palette (also "/" or Ctrl/⌘ K). */}
            <div className="nav-search wide-only" onMouseEnter={closeHover}>
              <SearchTrigger variant="nav" onOpen={closeMenu} />
            </div>

            <div className="topbar-actions" onMouseEnter={closeHover}>
              <button type="button" className="nav-search-toggle narrow-only" aria-label="Search tests" aria-haspopup="dialog" onClick={openSearch}>
                <Icon name="search" size={18} />
              </button>
              <button type="button" className="btn btn-primary btn-cta wide-only" onClick={bookVisit}>
                <span className="xl-only">Book a lab visit</span>
                <span className="xl-hide">Book visit</span>
              </button>
              <button type="button" className={`cart-btn ${menu === 'cart' ? 'is-open' : ''}`} aria-expanded={menu === 'cart'} onClick={() => toggle('cart')}>
                <Icon name="cart" size={18} />
                <span className="cart-label">Cart</span>
                <span key={cart.length} className="cart-count">
                  {cart.length}
                </span>
              </button>
              <button type="button" className={`btn drawer-btn narrow-only ${menu === 'drawer' ? 'is-open' : ''}`} aria-expanded={menu === 'drawer'} onClick={() => toggle('drawer')}>
                {menu === 'drawer' ? 'Close' : 'Menu'}
              </button>
            </div>
          </div>
        </div>

        {menu === 'tests' && <MegaMenu onClose={closeMenu} />}
        {menu === 'cart' && <CartMenu onClose={closeMenu} />}
        {menu === 'drawer' && <MobileDrawer onClose={closeMenu} />}
      </header>

      <main id="main">{children}</main>

      <SiteFooter />
    </div>
  )
}

function UtilityBar() {
  const s = useSettings()
  // Rendered on the server too (in the lab's time zone) so nothing swaps in after load;
  // the text is allowed to differ at the exact minute the lab opens or closes.
  const [open, setOpen] = useState(() => isLabOpenNow(s))
  useEffect(() => {
    const tick = () => setOpen(isLabOpenNow(s))
    tick()
    const id = setInterval(tick, 60_000)
    return () => clearInterval(id)
  }, [s])

  return (
    <div className="utility-bar">
      <div className="container utility-inner">
        <span className={`open-status ${open ? 'is-open' : 'is-closed'}`} suppressHydrationWarning>
          <span className="open-dot" />
          <strong suppressHydrationWarning>{open ? 'Open now' : 'Closed'}</strong>
          <span suppressHydrationWarning>· {open ? `Closes ${hourLabel(s.closeHour)}` : `Opens ${hourLabel(s.openHour)}`}</span>
        </span>
        <span className="utility-address wide-only">
          <Icon name="pin" size={14} />
          {s.address}
        </span>
        <div className="utility-links">
          <a href={s.mapsUrl} target="_blank" rel="noreferrer">
            <Icon name="pin" size={14} />
            Directions
          </a>
          <a href={`tel:${s.phone}`}>
            <Icon name="phone" size={14} />
            Call {s.phoneLabel}
          </a>
          <Link to="/desk" className="utility-staff wide-only">
            Staff area
          </Link>
        </div>
      </div>
    </div>
  )
}

function MegaMenu({ onClose }: { onClose: () => void }) {
  const { tests, packages, categories, conditions } = useCatalog()
  return (
    <div className="mega wide-only">
      <div className="mega-panel">
        <div className="mega-col">
          <div className="eyebrow">By category</div>
          <div className="mega-cats">
            {categories.slice(1).map((c) => (
              <Link key={c} to="/tests" search={{ cat: c }} className="list-btn" onClick={onClose}>
                <span>{c}</span>
                <span className="count">{tests.filter((t) => t.cat === c).length}</span>
              </Link>
            ))}
          </div>
        </div>
        <div className="mega-col">
          <div className="eyebrow">By condition</div>
          <div className="chip-row tight">
            {conditions
              .filter((c) => c.showOnHome)
              .map((c) => (
                <Link key={c.k} to="/tests" search={{ q: c.k }} className="chip chip-sm" onClick={onClose}>
                  {c.l}
                </Link>
              ))}
          </div>
        </div>
        <div className="mega-col">
          <div className="eyebrow">Packages</div>
          {packages.map((p) => (
            <Link key={p.id} to="/packages" className="list-row" onClick={onClose}>
              <span className="fw600">{p.name}</span>
              <span className="fw700 nowrap">{fmt(p.price)}</span>
            </Link>
          ))}
          <Link to="/tests" className="btn btn-soft btn-sm mega-all" onClick={onClose}>
            See all {tests.length} tests →
          </Link>
        </div>
      </div>
    </div>
  )
}

function CartLineRow({ id, name, sub, mrp, price, onRemove }: { id: string; name: string; sub: string; mrp: number; price: number; onRemove: (id: string) => void }) {
  const p = usePriceBits(mrp, price)
  return (
    <div className="cart-menu-item">
      <div className="grow min0">
        <div className="fw600 small">{name}</div>
        <div className="muted xxsmall">{sub}</div>
      </div>
      <span className="fw700 small nowrap">{p.priceFmt}</span>
      <button type="button" className="icon-btn" title="Remove" aria-label={`Remove ${name}`} onClick={() => onRemove(id)}>
        ×
      </button>
    </div>
  )
}

function CartMenu({ onClose }: { onClose: () => void }) {
  const { cartLines } = useLab()
  const toggleCart = useCartToggle()
  const { showDiscounts } = useSettings()
  const navigate = useNavigate()
  const sub = cartLines.reduce((a, l) => a + l.price, 0)
  const saved = showDiscounts ? cartLines.reduce((a, l) => a + l.mrp, 0) - sub : 0

  return (
    <div className="cart-menu" role="dialog" aria-label="Your cart">
      <div className="cart-menu-head">
        <div className="fw700 lg">Your cart</div>
        <div className="muted small">{plural(cartLines.length, 'item')}</div>
      </div>
      {cartLines.length === 0 && <div className="muted pad-y">No tests added yet.</div>}
      <div className="cart-menu-list">
        {cartLines.map((l) => (
          <CartLineRow key={l.id} {...l} onRemove={toggleCart} />
        ))}
      </div>
      {saved > 0 && (
        <div className="row-between savings small">
          <span>You save</span>
          <span>− {fmt(saved)}</span>
        </div>
      )}
      <div className="row-between fw700 xl">
        <span>Subtotal</span>
        <span>{fmt(sub)}</span>
      </div>
      <button
        type="button"
        className="btn btn-primary btn-md"
        disabled={cartLines.length === 0}
        onClick={() => {
          onClose()
          navigate({ to: '/cart', search: { step: 1 } })
        }}
      >
        Checkout
      </button>
    </div>
  )
}

function MobileDrawer({ onClose }: { onClose: () => void }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const s = useSettings()
  const { conditions } = useCatalog()
  const bookVisit = useBookVisit()
  const links = [...NAV, { to: '/cart', label: 'Cart' }, { to: '/desk', label: 'Staff area' }] as const

  return (
    <div className="drawer narrow-only">
      <SearchTrigger variant="drawer" onOpen={onClose} />
      <div className="drawer-links">
        {links.map((n) => (
          <Link key={n.to} to={n.to} className={`drawer-link ${pathname === n.to ? 'is-on' : ''}`} onClick={onClose}>
            <span>{n.label}</span>
            <span className="faint">›</span>
          </Link>
        ))}
      </div>
      <div className="chip-row tight">
        {conditions
          .filter((c) => c.showOnHome)
          .map((c) => (
            <Link key={c.k} to="/tests" search={{ q: c.k }} className="chip chip-sm" onClick={onClose}>
              {c.l}
            </Link>
          ))}
      </div>
      <button
        type="button"
        className="btn btn-primary btn-lg"
        onClick={() => {
          onClose()
          bookVisit()
        }}
      >
        Book a lab visit
      </button>
      <div className="drawer-contact">
        <a href={`tel:${s.phone}`} className="btn btn-outline btn-md">
          Call
        </a>
        <a href={s.mapsUrl} target="_blank" rel="noreferrer" className="btn btn-outline btn-md">
          Directions
        </a>
      </div>
      <div className="muted xsmall">{s.addressFull}</div>
    </div>
  )
}

function SiteFooter() {
  const s = useSettings()
  const { categories } = useCatalog()
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand stack-14">
          <div className="brand">
            <span className="brand-mark">
              <Icon name="flask" size={22} strokeWidth={2} />
            </span>
            <span className="brand-text">
              <span className="brand-name">Pathology Lab</span>
              <span className="brand-tag">Medical laboratory</span>
            </span>
          </div>
          <p className="footer-blurb">
            Clear prices, a short visit to the lab, and reports you can download from your phone. Open {hourLabel(s.openHour)} – {hourLabel(s.closeHour)}.
          </p>
        </div>
        <div>
          <div className="footer-title">Explore</div>
          <div className="footer-links">
            <Link to="/tests">All tests</Link>
            {categories.slice(1, 5).map((c) => (
              <Link key={c} to="/tests" search={{ cat: c }}>
                {c} tests
              </Link>
            ))}
            <Link to="/packages">Health packages</Link>
            <Link to="/reports">Download reports</Link>
          </div>
        </div>
        <div>
          <div className="footer-title">Visit or call</div>
          <div className="footer-contact">
            <div>
              <Icon name="pin" size={16} />
              <span>{s.addressFull}</span>
            </div>
            <a href={`tel:${s.phone}`}>
              <Icon name="phone" size={16} />
              {s.phoneLabel}
            </a>
            <a href={s.mapsUrl} target="_blank" rel="noreferrer">
              <Icon name="arrow" size={16} />
              Get directions
            </a>
          </div>
        </div>
      </div>
      <div className="container footer-inner">
        <div>© {new Date().getFullYear()} Pathology Lab · Prices in NPR, inclusive of taxes</div>
        <Link to="/desk">
          Staff area
        </Link>
      </div>
    </footer>
  )
}
