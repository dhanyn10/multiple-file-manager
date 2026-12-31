import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron'
import { IPC_CHANNELS } from '../../src/shared/ipc/contract'
import type { BulkOperationResult, ClearHistoryResult, IpcChannel, MfmApi } from '../../src/shared/ipc/contract'
import type { FileEntry, RenameOperation } from '../../src/shared/types'

function subscribe<T>(channel: IpcChannel, callback: (payload: T) => void): () => void {
  const listener = (_event: IpcRendererEvent, payload: T) => callback(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const mfmApi: MfmApi = {
  files: {
    openDirectoryDialog: () => ipcRenderer.send(IPC_CHANNELS.openDirectoryDialog),
    getDirectoryContents: (dirPath) =>
      ipcRenderer.send(IPC_CHANNELS.getDirectoryContents, dirPath),
    onDirectorySelected: (callback) =>
      subscribe<string>(IPC_CHANNELS.directorySelected, callback),
    onDirectoryContents: (callback) =>
      subscribe<FileEntry[]>(IPC_CHANNELS.directoryContents, callback),
  },
  actions: {
    rename: (dirPath, operations) =>
      ipcRenderer.invoke(IPC_CHANNELS.executeRename, dirPath, operations) as Promise<BulkOperationResult>,
    deleteFiles: (dirPath, fileNames) =>
      ipcRenderer.invoke(IPC_CHANNELS.executeDelete, dirPath, fileNames) as Promise<BulkOperationResult>,
    restore: (dirPath, fileNames) =>
      ipcRenderer.invoke(IPC_CHANNELS.executeRestore, dirPath, fileNames) as Promise<BulkOperationResult>,
  },
  history: {
    getRenameHistory: () =>
      ipcRenderer.invoke(IPC_CHANNELS.getRenameHistory) as Promise<RenameOperation[]>,
    clearRenameHistory: () =>
      ipcRenderer.invoke(IPC_CHANNELS.clearRenameHistory) as Promise<ClearHistoryResult>,
  },
  system: {
    openExternalLink: (url) => ipcRenderer.send(IPC_CHANNELS.openExternalLink, url),
    onMainProcessMessage: (callback) =>
      subscribe<string>(IPC_CHANNELS.mainProcessMessage, callback),
  },
}

contextBridge.exposeInMainWorld('mfm', mfmApi)
