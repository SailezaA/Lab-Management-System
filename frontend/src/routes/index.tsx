import { Link, createFileRoute } from '@tanstack/react-router'
import { Icon, type IconName } from '@/components/Icon'
import { SearchTrigger } from '@/components/SearchPalette'
import { AddButton, FastTag, Price } from '@/components/ui'
import { fmt, hourLabel, paramsLabel } from '@/lib/format'
import { POPULAR_IDS } from '@/lib/search'
import type { LabTest } from '@/lib/types'
import { useCatalog } from '@/store/LabStore'

export const Route = createFileRoute('/')({
  component: HomePage,
})

const HOW_STEPS: { icon: IconName; title: string; body: string }[] = [
  { icon: 'calendar', title: 'Book online', body: 'Pick tests and a time slot. Fasting slots are early morning.' },
  { icon: 'pin', title: 'Visit the lab', body: 'Come in at your slot. Your sample is taken in a few minutes.' },
  { icon: 'report', title: 'Reports on your phone', body: 'Download each report here as soon as the lab releases it.' },
]

const TRUST: { icon: IconName; title: string; body: string }[] = [
  { icon: 'shield', title: 'Prices before you book', body: 'Every test shows its price and MRP.' },
  { icon: 'clock', title: 'Preparation made clear', body: 'Fasting hours and sample type up front.' },
  { icon: 'calendar', title: 'Book a time slot', body: 'Early-morning slots for fasting tests.' },
  { icon: 'report', title: 'Reports online', body: 'Download with your phone number and booking ID.' },
]

function HomePage() {
  const { tests, packages, conditions, categories, settings } = useCatalog()
  const popular = POPULAR_IDS.map((id) => tests.find((t) => t.id === id)).filter((t): t is LabTest => !!t)
  const shown = popular.length ? popular : tests.slice(0, 4)

  return (
    <div className="page page-home">
      <section className="hero-band">
        <div className="container hero">
          <div className="hero-copy">
            <div className="pill-badge">
              <Icon name="calendar" size={14} />
              Book your lab visit online
            </div>
            <h1 className="display hero-title">
              Lab tests with clear prices, <em>booked in a minute.</em>
            </h1>
            <p className="hero-lede">Search by test name, or by what you're feeling. See fasting needs, sample type and report time before you book.</p>
            <SearchTrigger variant="hero" placeholder="Try “thyroid”, “HbA1c” or “fever”" />
            <div className="stack-10">
              <div className="label-sm">Search by condition</div>
              <div className="chip-row">
                {conditions
                  .filter((c) => c.showOnHome)
                  .map((c) => (
                    <Link key={c.k} to="/tests" search={{ q: c.k }} className="chip">
                      {c.l}
                    </Link>
                  ))}
              </div>
            </div>
          </div>

          <aside className="hero-panel" aria-label="Lab at a glance">
            <div className="hero-panel-title">Lab at a glance</div>
            <HeroFact icon="clock" k={`Open ${hourLabel(settings.openHour)} – ${hourLabel(settings.closeHour)}`} v={settings.address} />
            <HeroFact icon="pin" k="Visit the lab" v="Book a time slot online and skip the wait." />
            <HeroFact icon="report" k="Reports on this site" v="Released reports download as PDF with your booking ID." />
            <div className="hero-stats">
              <Stat n={tests.length} l="tests online" />
              <Stat n={packages.length} l="health packages" />
              <Stat n={Math.max(categories.length - 1, 0)} l="departments" />
            </div>
          </aside>
        </div>
      </section>

      <div className="container home-sections">
        {/* Trust points: one divided glass strip rather than four boxes */}
        <div className="trust-wrap">
          <div className="strip">
            {TRUST.map((t) => (
              <div key={t.title} className="strip-cell">
                <span className="strip-icon">
                  <Icon name={t.icon} size={19} />
                </span>
                <div className="min0">
                  <div className="fw700">{t.title}</div>
                  <div className="muted xsmall">{t.body}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Popular tests: a ranked list */}
        <section className="stack-20">
          <div className="section-head">
            <div className="stack-6">
              <div className="eyebrow">Most booked</div>
              <h2 className="display h2">Popular tests</h2>
            </div>
            <Link to="/tests">
              View all tests <Icon name="arrow" size={16} />
            </Link>
          </div>
          {shown.length === 0 && (
            <div className="empty">
              <div className="fw700 xl">Our test list is being updated</div>
              <div className="muted">Call us on {settings.phoneLabel || settings.phone} to book in the meantime.</div>
            </div>
          )}
          <div className="rank-list">
            {shown.map((t, i) => (
              <div key={t.id} className="rank-row">
                <span className="rank-n">{String(i + 1).padStart(2, '0')}</span>
                <Link to="/tests/$slug" params={{ slug: t.id }} className="card-link min0">
                  <div className="fw700 lg2">{t.name}</div>
                  <div className="muted small">
                    {t.cat} · {paramsLabel(t.params)} · Report {t.tat}
                  </div>
                </Link>
                <FastTag hours={t.fast} />
                <Price mrp={t.mrp} price={t.price} />
                <AddButton id={t.id} />
              </div>
            ))}
          </div>
        </section>

        {packages.length > 0 && (
          <section className="band band-dark">
            <div className="stack-8 band-copy">
              <div className="eyebrow">Health packages</div>
              <h2 className="display h2">Health packages from {fmt(Math.min(...packages.map((p) => p.price)))}</h2>
              <p className="band-lede">Groups of tests that are usually done together, priced lower than booking each one.</p>
            </div>
            <Link to="/packages" className="btn btn-gold btn-lg">
              Browse packages <Icon name="arrow" size={18} />
            </Link>
          </section>
        )}

        {/* How it works: a connected timeline */}
        <section className="stack-26">
          <div className="stack-6">
            <div className="eyebrow">Three steps</div>
            <h2 className="display h2">How it works</h2>
          </div>
          <ol className="timeline">
            {HOW_STEPS.map((h, i) => (
              <li key={h.title}>
                <span className="timeline-dot">
                  <Icon name={h.icon} size={24} />
                  <span className="timeline-n">{i + 1}</span>
                </span>
                <div className="stack-4">
                  <div className="fw700 lg2">{h.title}</div>
                  <div className="muted">{h.body}</div>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Reports: an open strip */}
        <section className="cta-strip">
          <div className="row-start gap-16">
            <span className="cta-strip-icon">
              <Icon name="report" size={24} />
            </span>
            <div>
              <div className="fw700 xl2">Already tested with us?</div>
              <div className="muted">Download your reports with your phone number and booking ID.</div>
            </div>
          </div>
          <Link to="/reports" className="btn btn-outline-accent btn-md">
            Get my reports <Icon name="arrow" size={16} />
          </Link>
        </section>
      </div>
    </div>
  )
}

function HeroFact({ icon, k, v }: { icon: IconName; k: string; v: string }) {
  return (
    <div className="hero-fact">
      <span className="hero-fact-icon">
        <Icon name={icon} size={20} />
      </span>
      <div className="min0">
        <div className="hero-fact-k">{k}</div>
        <div className="hero-fact-v">{v}</div>
      </div>
    </div>
  )
}

function Stat({ n, l }: { n: number; l: string }) {
  return (
    <div>
      <div className="hero-stat-n">{n}</div>
      <div className="hero-stat-l">{l}</div>
    </div>
  )
}
