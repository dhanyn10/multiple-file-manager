import { defineConfig, type Plugin } from 'vite'
import path from 'node:path'
import electron from 'vite-plugin-electron/simple'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Vite's dev server injects inline scripts (React Refresh preamble) and styles
// for HMR; keep strict CSP in production builds and allow them only in dev.
function devCspPlugin(): Plugin {
  return {
    name: 'mfm-dev-csp',
    apply: 'serve',
    transformIndexHtml(html) {
      return html
        .replace("script-src 'self';", "script-src 'self' 'unsafe-inline';")
        .replace("style-src 'self';", "style-src 'self' 'unsafe-inline';")
    },
  }
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    devCspPlugin(),
    electron({
      main: {
        // Shortcut of `build.lib.entry`. Use an explicit name to keep the output at dist-electron/main.js.
        entry: {
          main: path.join(import.meta.dirname, 'electron/main/index.ts'),
        },
      },
      preload: {
        // Shortcut of `build.rolldownOptions.input` (`build.rollupOptions.input` on Vite < 8).
        // Use an explicit name to keep the output at dist-electron/preload.mjs.
        input: {
          preload: path.join(import.meta.dirname, 'electron/preload/index.ts'),
        },
      },
    }),
  ],
})
