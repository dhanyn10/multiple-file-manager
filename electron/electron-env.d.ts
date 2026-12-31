/// <reference types="vite-plugin-electron/electron-env" />

declare namespace NodeJS {
  interface ProcessEnv {
    /**
     * The built directory structure
     *
     * ```tree
     * ├─┬─┬ dist
     * │ │ └── index.html
     * │ │
     * │ ├─┬ dist-electron
     * │ │ ├── main.js
     * │ │ └── preload.js
     * │
     * ```
     */
    APP_ROOT: string
    /** /dist/ or /public/ */
    VITE_PUBLIC: string
  }
}

// Used in Renderer process, expose in `preload.ts`
interface Window {
  ipcRenderer: {
    send: (channel: string, ...args: unknown[]) => void;
    on: (channel: string, listener: (event: import('electron').IpcRendererEvent, ...args: unknown[]) => void) => void;
    removeListener: (channel: string, listener: (event: import('electron').IpcRendererEvent, ...args: unknown[]) => void) => void;
    invoke: <T>(channel: string, ...args: unknown[]) => Promise<T>;
  }
}
