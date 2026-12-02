import { useToast } from '@/components/feedback'
import { useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { z } from 'zod'
import { Field, FormError } from '@/components/ui'
import { getStaff, login } from '@/functions/auth'

// Only same-site paths are allowed as post-login destinations.
const safePath = (p?: string) => (p && p.startsWith('/') && !p.startsWith('//') ? p : '/desk')

export const Route = createFileRoute('/login')({
  validateSearch: (s) => z.object({ redirect: z.string().max(200).optional().catch(undefined) }).parse(s),
  beforeLoad: async ({ search }) => {
    if (await getStaff()) throw redirect({ href: safePath(search.redirect) })
  },
  head: () => ({ meta: [{ title: 'Staff sign in · Pathology Lab' }, { name: 'robots', content: 'noindex' }] }),
  component: LoginPage,
})

function LoginPage() {
  const { redirect: to } = Route.useSearch()
  const router = useRouter()
  const [usr, setUsr] = useState('')
  const [pwd, setPwd] = useState('')
  const toast = useToast()
  const signIn = useMutation({
    mutationFn: (data: { usr: string; pwd: string }) => login({ data }),
    onSuccess: async (me) => {
      toast.success(`Welcome, ${me.fullName || me.user}`, { description: 'You are signed in to the staff area.' })
      await router.invalidate()
      await router.navigate({ href: safePath(to) })
    },
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    signIn.mutate({ usr, pwd })
  }

  return (
    <div className="container container-narrow page page-login">
      <form className="card login-card" onSubmit={submit}>
        <span className="staff-badge">Staff only</span>
        <h1 className="display h1-sm">Sign in</h1>
        <p className="muted">Use your lab ERP account. Your account needs the Lab Staff role.</p>
        <Field label="Email or username">
          <input className="input input-lg" autoComplete="username" value={usr} onChange={(e) => setUsr(e.target.value)} />
        </Field>
        <Field label="Password">
          <input className="input input-lg" type="password" autoComplete="current-password" value={pwd} onChange={(e) => setPwd(e.target.value)} />
        </Field>
        <FormError error={signIn.error} title="Couldn't sign you in" />
        <button type="submit" className="btn btn-primary btn-lg" disabled={signIn.isPending}>
          {signIn.isPending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  )
}
