// Server-only helpers for staff server functions.
import { redirect } from '@tanstack/react-router'
import { FrappeError, type StaffAuth } from './frappe'
import { staffSession } from './session'

/** For staff-only server functions: the caller's Frappe auth, or a redirect to /login. */
export async function requireStaffAuth(): Promise<StaffAuth> {
  const session = await staffSession()
  const { sid, csrf } = session.data
  if (!sid) throw redirect({ to: '/login' })
  return { sid, csrf }
}

/** Runs a staff call; an expired Frappe session clears ours and sends the user to /login. */
export async function asStaff<T>(fn: (auth: StaffAuth) => Promise<T>): Promise<T> {
  const auth = await requireStaffAuth()
  try {
    return await fn(auth)
  } catch (err) {
    if (err instanceof FrappeError && (err.status === 401 || err.excType === 'SessionExpired' || err.excType === 'CSRFTokenError')) {
      await (await staffSession()).clear()
      throw redirect({ to: '/login' })
    }
    throw err
  }
}
