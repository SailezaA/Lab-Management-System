import { defineConfig, loadEnv } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'
import { nitro } from 'nitro/vite'

// SSR app. All data comes from Frappe via server functions (src/functions/*),
// so the browser never talks to Frappe directly. `npm run build` emits a
// standalone Node server in .output/ (run with `npm start`).
export default defineConfig(({ mode }) => {
  // Server-only secrets (FRAPPE_*, SESSION_SECRET) for `vite dev`; real env vars win.
  for (const [k, v] of Object.entries(loadEnv(mode, process.cwd(), ''))) process.env[k] ??= v

  return {
    plugins: [tsconfigPaths(), tanstackStart(), nitro({ config: { preset: 'node-server' } }), viteReact()],
    server: { port: 3000 },
  }
})
