import { createCsrfMiddleware, createStart } from '@tanstack/react-start'

// Rejects cross-site calls to server functions (they carry the staff session cookie).
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === 'serverFn',
})

export const startInstance = createStart(() => ({
  defaultSsr: true,
  requestMiddleware: [csrfMiddleware],
}))
