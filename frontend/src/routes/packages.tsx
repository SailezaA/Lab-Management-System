import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '@/components/PageHeader'
import { Icon } from '@/components/Icon'
import { AddButton, FastTag, usePriceBits } from '@/components/ui'
import { offPct, packageCountLabel } from '@/lib/format'
import type { LabPackage } from '@/lib/types'
import { useCatalog, useSettings } from '@/store/LabStore'

export const Route = createFileRoute('/packages')({
  head: () => ({ meta: [{ title: 'Health packages · Pathology Lab' }] }),
  component: PackagesPage,
})

const SHOW_INCLUDED = 6

function PackagesPage() {
  const { packages } = useCatalog()
  const { showDiscounts } = useSettings()
  // Highlight the package with the biggest saving (from Frappe prices, not a hard-coded pick),
  // only when the lab shows discounts and some package actually saves money.
  const best = showDiscounts
    ? packages.reduce<LabPackage | null>((a, p) => (offPct(p.mrp, p.price) > (a ? offPct(a.mrp, a.price) : 0) ? p : a), null)
    : null
  return (
    <>
      <PageHeader eyebrow="Health packages" title="Packages for common check-ups" lede="One sample visit, several tests, one price — lower than booking each test on its own." />
      <div className="container page page-packages">
        {packages.length === 0 ? (
          <div className="empty">
            <div className="fw700 xl">No packages are available right now</div>
          </div>
        ) : (
          <div className="grid grid-280">
            {packages.map((p) => (
              <PlanCard key={p.id} p={p} featured={packages.length > 1 && p.id === best?.id} />
            ))}
          </div>
        )}
      </div>
    </>
  )
}

function PlanCard({ p, featured }: { p: LabPackage; featured: boolean }) {
  const more = p.items.length - SHOW_INCLUDED
  const price = usePriceBits(p.mrp, p.price)
  const save = price.mrpFmt ? offPct(p.mrp, p.price) : 0
  return (
    <article className={`plan ${featured ? 'is-featured' : ''}`}>
      <header className="plan-head">
        {featured && <div className="plan-ribbon">Best value</div>}
        {save > 0 && <span className="plan-save">Save {save}%</span>}
        <h2 className="plan-name">{p.name}</h2>
        <div className="plan-meta">{packageCountLabel(p)}</div>
        <div className="plan-price">
          <span className="price">{price.priceFmt}</span>
          {price.mrpFmt && <s className="mrp">{price.mrpFmt}</s>}
        </div>
      </header>
      <div className="plan-body">
        <div className="body-ink small">{p.forWho}</div>
        <ul className="plan-list">
          {p.items.slice(0, SHOW_INCLUDED).map((t) => (
            <li key={t.id}>
              <Icon name="check" size={16} strokeWidth={2.4} />
              {t.name.replace(/ \(.+\)/, '')}
            </li>
          ))}
          {more > 0 && <li className="more-label">+ {more} more tests</li>}
        </ul>
      </div>
      <footer className="plan-foot">
        <FastTag hours={p.fast} />
        <AddButton id={p.id} size="md" />
      </footer>
    </article>
  )
}
