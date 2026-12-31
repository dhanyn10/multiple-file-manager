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
type IpcChannel = import('../src/shared/ipc/contract').IpcChannel;

interface Window {
  ipcRenderer: {
    send: (channel: IpcChannel, ...args: unknown[]) => void;
    on: (channel: IpcChannel, listener: (event: import('electron').IpcRendererEvent, ...args: unknown[]) => void) => void;
    removeListener: (channel: IpcChannel, listener: (event: import('electron').IpcRendererEvent, ...args: unknown[]) => void) => void;
    invoke: <T>(channel: IpcChannel, ...args: unknown[]) => Promise<T>;
  }
}
