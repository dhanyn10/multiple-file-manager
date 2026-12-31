import { defineConfig } from 'vite'
import path from 'node:path'
import electron from 'vite-plugin-electron/simple'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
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
