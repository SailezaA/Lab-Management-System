import { createIsomorphicFn } from '@tanstack/react-start'
import { getCookie } from '@tanstack/react-start/server'

// The cart is just a list of test/package slugs in a cookie, so the server can render
// the cart count and /cart page during SSR. Prices always come from Frappe.
export const CART_COOKIE = 'ppl_cart'
const SLUG = /^[a-z0-9-]{1,60}$/

export function parseCart(raw: string | undefined | null): string[] {
  if (!raw) return []
  const ids = decodeURIComponent(raw).split(',').filter((x) => SLUG.test(x))
  return [...new Set(ids)].slice(0, 30)
}

export const readCart = createIsomorphicFn()
  .server(() => parseCart(getCookie(CART_COOKIE)))
  .client(() => parseCart(document.cookie.split('; ').find((c) => c.startsWith(CART_COOKIE + '='))?.slice(CART_COOKIE.length + 1)))

export function writeCart(ids: string[]) {
  const secure = location.protocol === 'https:' ? '; secure' : ''
  document.cookie = `${CART_COOKIE}=${encodeURIComponent(ids.join(','))}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax${secure}`
}
