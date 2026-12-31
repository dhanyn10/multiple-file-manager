import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron'
import type { IpcChannel } from '../../src/shared/ipc/contract'

// --------- Expose some API to the Renderer process ---------
contextBridge.exposeInMainWorld('ipcRenderer', {
  send: (channel: IpcChannel, ...args: unknown[]) => ipcRenderer.send(channel, ...args),
  on: (channel: IpcChannel, listener: (event: IpcRendererEvent, ...args: unknown[]) => void) => {
    ipcRenderer.on(channel, listener)
  },
  removeListener: (channel: IpcChannel, listener: (event: IpcRendererEvent, ...args: unknown[]) => void) => {
    ipcRenderer.removeListener(channel, listener)
  },
  invoke: (channel: IpcChannel, ...args: unknown[]) => ipcRenderer.invoke(channel, ...args),
})
