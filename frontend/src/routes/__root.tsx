/// <reference types="vite/client" />
import type { QueryClient } from '@tanstack/react-query'
import { HeadContent, Outlet, Scripts, createRootRouteWithContext } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { AppShell } from '@/components/AppShell'
import { ConfirmProvider, ToastProvider } from '@/components/feedback'
import { SearchPaletteProvider } from '@/components/SearchPalette'
import { readCart } from '@/lib/cart'
import { catalogQuery } from '@/queries'
import { LabProvider } from '@/store/LabStore'
import appCss from '@/styles.css?url'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // Header, menus and prices everywhere need the catalogue, so it is part of the first byte.
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(catalogQuery)
    return { cart: readCart() }
  },
  staleTime: Infinity, // the cart cookie is read once; afterwards the client owns it
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Pathology Lab · Lab tests with clear prices' },
      { name: 'description', content: 'Search lab tests by name or condition, see fasting and report times, and book a lab visit.' },
      { property: 'og:site_name', content: 'Pathology Lab' },
      { property: 'og:type', content: 'website' },
      { name: 'theme-color', content: '#FBF6F1' },
    ],
    links: [
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700&family=Figtree:wght@400;500;600;700&display=optional',
      },
      { rel: 'stylesheet', href: appCss },
    ],
  }),
  shellComponent: Document,
  component: Root,
})

function Document({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}

function Root() {
  const { cart } = Route.useLoaderData()
  return (
    <ToastProvider>
      <ConfirmProvider>
        <LabProvider initialCart={cart}>
          <SearchPaletteProvider>
            <AppShell>
              <Outlet />
            </AppShell>
          </SearchPaletteProvider>
        </LabProvider>
      </ConfirmProvider>
    </ToastProvider>
  )
}
