export interface FileEntry {
  name: string;
  isDirectory: boolean;
}

export interface RenameOperation {
  originalName: string;
  newName: string;
  timestamp?: string;
}
