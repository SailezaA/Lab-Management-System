import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import type { StaffUser } from '@/lib/types'
import { FrappeError, frappeCall, frappeFetch, toFrappeError, type StaffAuth } from '@/server/frappe'
import { staffSession } from '@/server/session'

interface WhoAmI {
  user: string
  fullName: string
  isStaff: boolean
}

function sidFrom(res: Response): string | undefined {
  for (const c of res.headers.getSetCookie()) {
    const m = /^sid=([^;]+)/.exec(c)
    if (m && m[1] !== 'Guest') return m[1]
  }
  return undefined
}

/** Signs in with Frappe credentials; only users with the Lab Staff role are let in. */
export const login = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z.object({ usr: z.string().trim().min(1, 'Enter your email or username.'), pwd: z.string().min(1, 'Enter your password.') }).parse(input),
  )
  .handler(async ({ data }) => {
    const res = await frappeFetch('login', { http: 'POST', auth: 'none', args: { usr: data.usr, pwd: data.pwd } })
    if (!res.ok) {
      const err = await toFrappeError(res, 'login')
      throw new Error(err.isAuth ? 'Incorrect email or password.' : err.message)
    }
    const sid = sidFrom(res)
    if (!sid) throw new Error('Frappe did not start a session. Please try again.')

    const auth: StaffAuth = { sid }
    const me = await frappeCall<WhoAmI>('pathology_lab.api.auth.whoami', { auth })
    if (!me.isStaff) {
      await frappeFetch('logout', { http: 'POST', auth }).catch(() => undefined)
      throw new Error("This account doesn't have staff access to the website.")
    }
    const csrf = await frappeCall<string>('pathology_lab.api.auth.csrf', { auth })

    const session = await staffSession()
    await session.update({ sid, csrf, user: me.user, fullName: me.fullName })
    return { user: me.user, fullName: me.fullName } satisfies StaffUser
  })

export const logout = createServerFn({ method: 'POST' }).handler(async () => {
  const session = await staffSession()
  const { sid, csrf } = session.data
  if (sid) await frappeFetch('logout', { http: 'POST', auth: { sid, csrf } }).catch(() => undefined)
  await session.clear()
  return { ok: true }
})

/** The signed-in staff member, re-checked against Frappe, or null. */
export const getStaff = createServerFn({ method: 'GET' }).handler(async (): Promise<StaffUser | null> => {
  const session = await staffSession()
  const { sid, csrf } = session.data
  if (!sid) return null
  try {
    const me = await frappeCall<WhoAmI>('pathology_lab.api.auth.whoami', { auth: { sid, csrf } })
    if (me.user === 'Guest' || !me.isStaff) {
      await session.clear()
      return null
    }
    return { user: me.user, fullName: me.fullName }
  } catch (err) {
    if (err instanceof FrappeError && err.isAuth) {
      await session.clear()
      return null
    }
    throw err
  }
})
