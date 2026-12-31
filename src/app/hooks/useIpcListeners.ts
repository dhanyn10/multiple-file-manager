import { useEffect } from 'react';
import type { IpcRendererEvent } from 'electron';
import type { FileEntry } from '../../shared/types';
import { IPC_CHANNELS } from '../../shared/ipc/contract';

interface IpcListeners {
  onDirectorySelected: (path: string) => void;
  onDirectoryContents: (files: FileEntry[]) => void;
  onRenameComplete: () => void;
}

export const useIpcListeners = ({
  onDirectorySelected,
  onDirectoryContents,
  onRenameComplete,
}: IpcListeners) => {
  useEffect(() => {
    const handleDirectorySelected = (_event: IpcRendererEvent, ...args: unknown[]) => {
      const [path] = args;
      if (typeof path === 'string') {
        onDirectorySelected(path);
      }
    };
    const handleDirectoryContents = (_event: IpcRendererEvent, ...args: unknown[]) => {
      const [files] = args;
      if (Array.isArray(files)) {
        onDirectoryContents(files as FileEntry[]);
      }
    };
    const handleRenameComplete = () => onRenameComplete();

    window.ipcRenderer.on(IPC_CHANNELS.directorySelected, handleDirectorySelected);
    window.ipcRenderer.on(IPC_CHANNELS.directoryContents, handleDirectoryContents);
    window.ipcRenderer.on(IPC_CHANNELS.renameComplete, handleRenameComplete);

    return () => {
      window.ipcRenderer.removeListener(IPC_CHANNELS.directorySelected, handleDirectorySelected);
      window.ipcRenderer.removeListener(IPC_CHANNELS.directoryContents, handleDirectoryContents);
      window.ipcRenderer.removeListener(IPC_CHANNELS.renameComplete, handleRenameComplete);
    };
  }, [onDirectorySelected, onDirectoryContents, onRenameComplete]);
};