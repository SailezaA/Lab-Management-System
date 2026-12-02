import type { ReactNode } from 'react'

/** Frosted header band shared by every inner page, so titles look the same site-wide. */
export function PageHeader({ eyebrow, title, lede, children }: { eyebrow: string; title: ReactNode; lede?: ReactNode; children?: ReactNode }) {
  return (
    <section className="page-head">
      <div className="container page-head-inner">
        <div className="page-head-copy">
          <div className="eyebrow">{eyebrow}</div>
          <h1 className="display h1-page">{title}</h1>
          {lede && <p className="lede">{lede}</p>}
        </div>
        {children}
      </div>
    </section>
  )
}
