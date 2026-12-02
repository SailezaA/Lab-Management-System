import { useToast } from '@/components/feedback'
import { useMutation } from '@tanstack/react-query'
import { Link, Outlet, createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { getStaff, logout } from '@/functions/auth'

/** Pathless layout guarding every staff page with the Frappe session. */
export const Route = createFileRoute('/_staff')({
  beforeLoad: async ({ location }) => {
    const staff = await getStaff()
    if (!staff) throw redirect({ to: '/login', search: { redirect: location.href } })
    return { staff }
  },
  head: () => ({ meta: [{ name: 'robots', content: 'noindex' }] }),
  component: StaffLayout,
})

function StaffLayout() {
  return (
    <>
      <StaffBar />
      <Outlet />
    </>
  )
}

/** Staff tabs plus who is signed in. */
function StaffBar() {
  const { staff } = Route.useRouteContext()
  const router = useRouter()
  const toast = useToast()
  const signOut = useMutation({
    mutationFn: () => logout(),
    onError: () => toast.error("Couldn't sign out", { description: 'Please try again.' }),
    onSuccess: async () => {
      toast.info('Signed out', { description: 'You have left the staff area.' })
      await router.invalidate()
      await router.navigate({ to: '/' })
    },
  })

  return (
    <div className="staff-bar no-print">
      <div className="container staff-bar-inner">
        <span className="staff-badge">Staff</span>
        <nav className="staff-tabs" aria-label="Staff pages">
          <Link to="/desk" className="staff-tab" activeProps={{ className: 'is-on', 'aria-current': 'page' }}>
            Lab visits
          </Link>
          <Link to="/admin" className="staff-tab" activeProps={{ className: 'is-on', 'aria-current': 'page' }}>
            Tests & prices
          </Link>
        </nav>
        <span className="staff-who muted small">{staff.fullName || staff.user}</span>
        <button type="button" className="btn btn-sm btn-muted" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
          {signOut.isPending ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    </div>
  )
}
