import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Icon, type IconName } from '@/components/Icon'
import { AddButton, usePriceBits } from '@/components/ui'
import { capitalize, fastLabel, fmt } from '@/lib/format'
import { testQuery } from '@/queries'
import { useLab, useSettings } from '@/store/LabStore'

export const Route = createFileRoute('/tests/$slug')({
  // Awaited so the title/description are in the SSR <head> for search engines.
  loader: async ({ context, params }) => {
    const { test } = await context.queryClient.ensureQueryData(testQuery(params.slug))
    return { name: test.name, about: test.about }
  },
  head: ({ loaderData }) =>
    loaderData
      ? {
          meta: [
            { title: `${loaderData.name} · price & preparation · Pathology Lab` },
            { name: 'description', content: loaderData.about },
            { property: 'og:title', content: loaderData.name },
          ],
        }
      : {},
  component: TestDetailPage,
})

function TestDetailPage() {
  const { slug } = Route.useParams()
  const { data } = useSuspenseQuery(testQuery(slug))
  const { test: t, related } = data
  const { cart } = useLab()
  const settings = useSettings()
  const navigate = useNavigate()
  const p = usePriceBits(t.mrp, t.price)

  const facts: { k: string; v: string; icon: IconName }[] = [
    { k: 'Sample', v: t.sample, icon: 'drop' },
    { k: 'Fasting', v: t.fast ? `${t.fast} hours` : 'Not needed', icon: 'clock' },
    { k: 'Report in', v: t.tat, icon: 'report' },
    { k: 'Parameters', v: String(t.params), icon: 'pulse' },
  ]
  const prep = t.fast
    ? `Fast for ${t.fast} hours before the sample is taken. Water is fine. Take morning medicines only if your doctor agrees.`
    : 'No fasting needed. Continue your usual medicines unless your doctor says otherwise.'

  return (
    <div className="container page page-detail">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/tests">All tests</Link>
        <span>/</span>
        <Link to="/tests" search={{ cat: t.cat }}>
          {t.cat}
        </Link>
        <span>/</span>
        <span aria-current="page">{t.name}</span>
      </nav>

      <div className="split">
        <div className="split-main stack-26">
          <div className="stack-8">
            <span className="tag tag-cat self-start">{t.cat}</span>
            <h1 className="display h1-detail">{t.name}</h1>
            <div className="muted">
              {t.aka && <>Also called {t.aka} · </>}Code {t.code}
            </div>
          </div>

          <div className="strip">
            {facts.map((f) => (
              <div key={f.k} className="strip-cell">
                <span className="strip-icon">
                  <Icon name={f.icon} size={19} />
                </span>
                <div className="min0">
                  <div className="fact-k">{f.k}</div>
                  <div className="fact-v">{f.v}</div>
                </div>
              </div>
            ))}
          </div>

          {t.about && (
            <div className="stack-8">
              <h2 className="h-section">About this test</h2>
              <p className="body-copy">{t.about}</p>
            </div>
          )}

          <div className={`prep ${t.fast ? 'prep-fast' : 'prep-nofast'}`}>
            <span className="prep-icon">
              <Icon name={t.fast ? 'clock' : 'check'} size={19} />
            </span>
            <div className="stack-4">
              <div className="prep-title">Before your test</div>
              <div className="body-ink">{prep}</div>
            </div>
          </div>

          {t.cond.length > 0 && (
            <div className="stack-10">
              <h2 className="h-section">Often booked for</h2>
              <div className="chip-row">
                {t.cond.map((c) => (
                  <Link key={c} to="/tests" search={{ q: c }} className="chip chip-sm">
                    {capitalize(c)}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        <aside className="price-box">
          <div className="price-line">
            <span className="display price-xl">{p.priceFmt}</span>
            {p.mrpFmt && <s className="mrp">{p.mrpFmt}</s>}
            {p.offLabel && <span className="off small">{p.offLabel}</span>}
          </div>
          <AddButton id={t.id} size="lg" long />
          <button type="button" className="btn btn-outline btn-md" onClick={() => navigate({ to: '/cart', search: { step: 1 } })}>
            Go to cart · {cart.length}
          </button>
          <div className="price-box-notes">
            <div>
              <Icon name="pin" size={16} />
              Sample taken at the lab: {settings.address}
            </div>
            <div>
              <Icon name="report" size={16} />
              Download the report on this site
            </div>
            <div>
              <Icon name="shield" size={16} />
              Price confirmed by the lab when you book
            </div>
          </div>
        </aside>
      </div>

      {related.length > 0 && (
        <section className="stack-14">
          <h2 className="display h2-sm">Related tests</h2>
          <div className="mini-list">
            {related.map((r) => (
              <div key={r.id} className="mini-row">
                <Link to="/tests/$slug" params={{ slug: r.id }} className="card-link min0">
                  <div className="fw700">{r.name}</div>
                  <div className="muted small">
                    {fmt(r.price)} · {fastLabel(r.fast)}
                  </div>
                </Link>
                <AddButton id={r.id} size="sm" />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
