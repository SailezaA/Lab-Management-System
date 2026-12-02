import type { LabPackage, LabSettings, LabTest } from './types'

export const fmt = (n: number) => 'Rs. ' + Math.round(n).toLocaleString('en-IN')

export const offPct = (mrp: number, price: number) => (mrp > 0 ? Math.round((1 - price / mrp) * 100) : 0)

export const fastLabel = (hours: number) => (hours ? `Fasting ${hours} hrs` : 'No fasting')

export const paramsLabel = (n: number) => (n === 1 ? '1 parameter' : `${n} parameters`)

export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Price display bits; MRP and "% off" are hidden when there is no real discount. */
export function priceBits(mrp: number, price: number, showDiscounts: boolean) {
  const discounted = showDiscounts && mrp > price
  return {
    priceFmt: fmt(price),
    mrpFmt: discounted ? fmt(mrp) : '',
    offLabel: discounted ? `${offPct(mrp, price)}% off` : '',
  }
}

export const packageCountLabel = (p: LabPackage) => `${plural(p.items.length, 'test')} · ${p.params} parameters`

export function isLabOpenNow(s: Pick<LabSettings, 'timeZone' | 'openHour' | 'closeHour'>, now = new Date()) {
  const hour = Number(now.toLocaleString('en-US', { timeZone: s.timeZone, hour: 'numeric', hour12: false })) % 24
  return hour >= s.openHour && hour < s.closeHour
}

const to12h = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`
export const hourLabel = to12h

/** A line in the cart, priced from the Frappe catalogue (the server re-prices on booking). */
export interface CartLine {
  id: string
  name: string
  sub: string
  price: number
  mrp: number
  fast: number
}

export function cartLines(ids: string[], tests: LabTest[], packages: LabPackage[]): CartLine[] {
  const t = new Map(tests.map((x) => [x.id, x]))
  const p = new Map(packages.map((x) => [x.id, x]))
  return ids.flatMap((id): CartLine[] => {
    const test = t.get(id)
    if (test) return [{ id, name: test.name, sub: `${test.sample} · ${fastLabel(test.fast)} · Report ${test.tat}`, price: test.price, mrp: test.mrp, fast: test.fast }]
    const pkg = p.get(id)
    if (pkg) return [{ id, name: `${pkg.name} package`, sub: packageCountLabel(pkg), price: pkg.price, mrp: pkg.mrp, fast: pkg.fast }]
    return [] // no longer listed in Frappe
  })
}

