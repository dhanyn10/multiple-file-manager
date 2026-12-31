import type { FileEntry, RenameOperation } from '../types';

export const IPC_CHANNELS = {
  openDirectoryDialog: 'open-directory-dialog',
  directorySelected: 'directory-selected',
  getDirectoryContents: 'get-directory-contents',
  directoryContents: 'directory-contents',
  executeRename: 'execute-rename',
  executeDelete: 'execute-delete',
  executeRestore: 'execute-restore',
  renameComplete: 'rename-complete',
  getRenameHistory: 'get-rename-history',
  clearRenameHistory: 'clear-rename-history',
  openExternalLink: 'open-external-link',
  mainProcessMessage: 'main-process-message',
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];

export interface RenameCompleteResult {
  success: boolean;
  error?: string;
}

export interface ClearHistoryResult {
  success: boolean;
  error?: string;
}

export interface DirectoryContentsPayload {
  files: FileEntry[];
}

export interface ExecuteRenamePayload {
  dirPath: string;
  operations: RenameOperation[];
}
