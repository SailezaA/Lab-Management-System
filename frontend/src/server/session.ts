// Sealed, httpOnly cookie that holds the staff member's Frappe session (sid + CSRF token).
// The sid never reaches browser JavaScript; server functions attach it to Frappe calls.
import { useSession } from '@tanstack/react-start/server'
import { env } from './env'

export interface StaffSession {
  sid?: string
  csrf?: string
  user?: string
  fullName?: string
}

export function staffSession() {
  return useSession<StaffSession>({
    name: 'ppl_staff',
    password: env().SESSION_SECRET,
    maxAge: 60 * 60 * 8, // one working day
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    },
  })
}
