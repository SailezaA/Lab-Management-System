// Server-only Frappe RPC client. Every read and write of the website goes through here.
import { env } from './env'

export interface StaffAuth {
  sid: string
  csrf?: string
}

type Auth = 'service' | StaffAuth | 'none'

interface CallOptions {
  args?: Record<string, unknown>
  http?: 'GET' | 'POST'
  auth?: Auth
  timeoutMs?: number
}

/** A Frappe error with a message that is safe to show to the person using the site. */
export class FrappeError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly excType?: string,
  ) {
    super(message)
    this.name = 'FrappeError'
  }

  get isAuth() {
    return this.status === 401 || this.status === 403 || this.excType === 'AuthenticationError' || this.excType === 'SessionExpired'
  }

  get isNotFound() {
    return this.status === 404 || this.excType === 'DoesNotExistError'
  }
}

const GENERIC = 'Something went wrong. Please try again.'
// Messages from these exception types were written for patients/staff and can be shown as-is.
const USER_FACING = new Set(['ValidationError', 'MandatoryError', 'AuthenticationError', 'PermissionError', 'RateLimitExceededError', 'DoesNotExistError', 'LinkValidationError'])

const stripHtml = (s: string) => s.replace(/<[^>]+>/g, '').trim()

function messageFrom(body: any, status: number): string {
  try {
    if (body?._server_messages) {
      const msgs = JSON.parse(body._server_messages) as string[]
      for (const m of msgs) {
        const parsed = JSON.parse(m)
        if (parsed?.message) return stripHtml(String(parsed.message))
      }
    }
  } catch {
    /* fall through */
  }
  if (typeof body?.message === 'string' && status < 500) return stripHtml(body.message)
  return GENERIC
}

export function frappeHeaders(auth: Auth, http: 'GET' | 'POST'): Record<string, string> {
  const e = env()
  const h: Record<string, string> = { Accept: 'application/json' }
  if (e.FRAPPE_SITE) h['X-Frappe-Site-Name'] = e.FRAPPE_SITE
  if (auth === 'service') h.Authorization = `token ${e.FRAPPE_API_KEY}:${e.FRAPPE_API_SECRET}`
  else if (auth !== 'none') {
    h.Cookie = `sid=${auth.sid}`
    if (http === 'POST' && auth.csrf) h['X-Frappe-CSRF-Token'] = auth.csrf
  }
  return h
}

export function methodUrl(method: string, args?: Record<string, unknown>) {
  const url = new URL(`/api/method/${method}`, env().FRAPPE_URL)
  if (args) {
    for (const [k, v] of Object.entries(args)) {
      if (v === undefined || v === null) continue
      url.searchParams.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v))
    }
  }
  return url
}

/** Low-level request; returns the raw Response (used for PDFs and login cookies). */
export async function frappeFetch(method: string, { args, http = 'GET', auth = 'service', timeoutMs = 10_000 }: CallOptions = {}) {
  const headers = frappeHeaders(auth, http)
  let url: URL
  let body: string | undefined
  if (http === 'GET') url = methodUrl(method, args)
  else {
    url = methodUrl(method)
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(args ?? {})
  }
  try {
    return await fetch(url, { method: http, headers, body, signal: AbortSignal.timeout(timeoutMs), redirect: 'manual' })
  } catch (err) {
    console.error(`[frappe] ${method} failed to connect`, err)
    throw new FrappeError('The lab system is not reachable right now. Please try again shortly.', 503)
  }
}

export async function toFrappeError(res: Response, method: string): Promise<FrappeError> {
  let body: any = null
  try {
    body = await res.json()
  } catch {
    /* non-JSON error page */
  }
  const excType: string | undefined = body?.exc_type
  const message = excType && !USER_FACING.has(excType) ? GENERIC : messageFrom(body, res.status)
  if (res.status >= 500 || !USER_FACING.has(excType ?? '')) console.error(`[frappe] ${method} → ${res.status} ${excType ?? ''}`, body?.exception ?? '')
  return new FrappeError(message, res.status, excType)
}

/** Call a whitelisted method and return its `message`. Throws FrappeError on failure. */
export async function frappeCall<T>(method: string, opts: CallOptions = {}): Promise<T> {
  const res = await frappeFetch(method, opts)
  if (!res.ok) throw await toFrappeError(res, method)
  const data = (await res.json()) as { message: T }
  return data.message
}
