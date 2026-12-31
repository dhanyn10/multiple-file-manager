import { useState, useCallback, useEffect, useRef } from 'react';
import type { FileEntry } from '../../../shared/types';

function toggleFileSelection(selectedFiles: Set<string>, fileName: string): Set<string> {
  const nextSelection = new Set(selectedFiles);
  if (nextSelection.has(fileName)) {
    nextSelection.delete(fileName);
  } else {
    nextSelection.add(fileName);
  }
  return nextSelection;
}

function selectFileRange(
  files: FileEntry[],
  selectedFiles: Set<string>,
  lastSelectedFile: string,
  fileName: string,
): Set<string> {
  const lastIndex = files.findIndex(file => file.name === lastSelectedFile);
  const currentIndex = files.findIndex(file => file.name === fileName);
  if (lastIndex === -1 || currentIndex === -1) {
    return toggleFileSelection(selectedFiles, fileName);
  }

  const nextSelection = new Set(selectedFiles);
  const start = Math.min(lastIndex, currentIndex);
  const end = Math.max(lastIndex, currentIndex);
  for (let i = start; i <= end; i++) {
    if (!files[i].isDirectory) {
      nextSelection.add(files[i].name);
    }
  }
  return nextSelection;
}

export const useFileManagement = () => {
  const [directory, setDirectory] = useState('');
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
  const [lastSelectedFile, setLastSelectedFile] = useState<string | null>(null);
  const [recentlyRenamed, setRecentlyRenamed] = useState<Set<string>>(new Set());
  const highlightTimeoutRef = useRef<number | null>(null);

  const clearHighlightTimeout = useCallback(() => {
    if (highlightTimeoutRef.current !== null) {
      window.clearTimeout(highlightTimeoutRef.current);
      highlightTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearHighlightTimeout();
  }, [clearHighlightTimeout]);

  const handleDirectorySelected = useCallback((path: string) => {
    clearHighlightTimeout();
    setDirectory(path);
    window.mfm.files.getDirectoryContents(path);
    setSelectedFiles(new Set());
    setLastSelectedFile(null);
  }, [clearHighlightTimeout]);

  const handleDirectoryContents = useCallback((fileList: FileEntry[]) => {
    const onlyFiles = fileList.filter(file => !file.isDirectory);
    setFiles(onlyFiles);
    clearHighlightTimeout();
    // After the file list is updated, clear the highlight after a delay
    highlightTimeoutRef.current = window.setTimeout(() => {
      setRecentlyRenamed(new Set());
      highlightTimeoutRef.current = null;
    }, 5000); // Highlight will last for 5 seconds
  }, [clearHighlightTimeout]);

  const handleFileSelect = (fileName: string, isShiftClick: boolean) => {
    const newSelectedFiles = isShiftClick && lastSelectedFile
      ? selectFileRange(files, selectedFiles, lastSelectedFile, fileName)
      : toggleFileSelection(selectedFiles, fileName);

    setSelectedFiles(newSelectedFiles);
    setLastSelectedFile(fileName);
  };

  const handleSelectAll = () => {
    const allFileNames = new Set(files.map(f => f.name));
    setSelectedFiles(allFileNames);
    setLastSelectedFile(null);
  };

  const handleDeselectAll = () => {
    setSelectedFiles(new Set());
    setLastSelectedFile(null);
  };

  return {
    directory, setDirectory,
    files, setFiles,
    selectedFiles, setSelectedFiles,
    lastSelectedFile, setLastSelectedFile,
    recentlyRenamed, setRecentlyRenamed,
    handleDirectorySelected, handleDirectoryContents,
    handleFileSelect, handleSelectAll, handleDeselectAll,
  };
};