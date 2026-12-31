import type { FileEntry, RenameOperation } from '../types';

export const IPC_CHANNELS = {
  openDirectoryDialog: 'open-directory-dialog',
  directorySelected: 'directory-selected',
  getDirectoryContents: 'get-directory-contents',
  directoryContents: 'directory-contents',
  executeRename: 'execute-rename',
  executeDelete: 'execute-delete',
  executeRestore: 'execute-restore',
  getRenameHistory: 'get-rename-history',
  clearRenameHistory: 'clear-rename-history',
  openExternalLink: 'open-external-link',
  mainProcessMessage: 'main-process-message',
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];

export interface BulkOperationItemResult {
  item: string;
  target?: string;
  success: boolean;
  error?: string;
  timestamp?: string;
}

export interface BulkOperationResult {
  success: boolean;
  error?: string;
  results: BulkOperationItemResult[];
}

export interface ClearHistoryResult {
  success: boolean;
  error?: string;
}

export interface MfmApi {
  files: {
    openDirectoryDialog: () => void;
    getDirectoryContents: (dirPath: string) => void;
    onDirectorySelected: (callback: (path: string) => void) => () => void;
    onDirectoryContents: (callback: (files: FileEntry[]) => void) => () => void;
  };
  actions: {
    rename: (dirPath: string, operations: RenameOperation[]) => Promise<BulkOperationResult>;
    deleteFiles: (dirPath: string, fileNames: string[]) => Promise<BulkOperationResult>;
    restore: (dirPath: string, fileNames: string[]) => Promise<BulkOperationResult>;
  };
  history: {
    getRenameHistory: () => Promise<RenameOperation[]>;
    clearRenameHistory: () => Promise<ClearHistoryResult>;
  };
  system: {
    openExternalLink: (url: string) => void;
    onMainProcessMessage: (callback: (message: string) => void) => () => void;
  };
}
