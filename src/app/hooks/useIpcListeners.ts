import { useEffect } from 'react';
import type { FileEntry } from '../../shared/types';

interface IpcListeners {
  onDirectorySelected: (path: string) => void;
  onDirectoryContents: (files: FileEntry[]) => void;
}

export const useIpcListeners = ({
  onDirectorySelected,
  onDirectoryContents,
}: IpcListeners) => {
  useEffect(() => {
    const unsubscribeDirectorySelected = window.mfm.files.onDirectorySelected(onDirectorySelected);
    const unsubscribeDirectoryContents = window.mfm.files.onDirectoryContents(onDirectoryContents);

    return () => {
      unsubscribeDirectorySelected();
      unsubscribeDirectoryContents();
    };
  }, [onDirectorySelected, onDirectoryContents]);
};
