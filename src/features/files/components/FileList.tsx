import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFolder } from '@fortawesome/free-solid-svg-icons';
import { getFileIcon } from '../lib/getFileIcon';
import FileNameWithCursor from './FileNameWithCursor';
import type { FileEntry } from '../../../shared/types';

interface FileListProps {
  currentFiles: FileEntry[];
  selectedFiles: Set<string>;
  highlightedFiles: Set<string>;
  activeAction: string; // Now just a generic indicator
  startIndex: number | null;
  endIndex: number | null;
  onFileSelect: (fileName: string, isShiftClick: boolean) => void;
}

function getFileItemClass(
  file: FileEntry,
  highlightedFiles: Set<string>,
  selectedFiles: Set<string>,
): string {
  if (file.isDirectory) {
    return 'cursor-default hover:bg-gray-100';
  }
  if (highlightedFiles.has(file.name)) {
    return 'bg-blue-100 hover:bg-white cursor-pointer';
  }
  if (selectedFiles.has(file.name)) {
    return 'bg-blue-100 hover:bg-blue-50 cursor-pointer';
  }
  return 'cursor-pointer hover:bg-blue-50';
}

const FileList = ({
  currentFiles,
  selectedFiles,
  highlightedFiles,
  activeAction,
  startIndex,
  endIndex,
  onFileSelect,
}: FileListProps) => {
  const handleItemClick = (e: React.MouseEvent, file: FileEntry) => {
    // Selection only applies to files, not folders
    if (file.isDirectory) {
      return;
    }
    onFileSelect(file.name, e.shiftKey);
  };

  const showCursor =
    activeAction === 'rename-by-index' ||
    activeAction === 'insert-at-index';


  return (
    <div className="h-full overflow-y-auto bg-white rounded-md border border-gray-200">
      <ul className="divide-y divide-gray-200 select-none">
        {currentFiles.map((file) => (
          <li key={file.name}>
            <button
              type="button"
              disabled={file.isDirectory}
              onClick={(e) => handleItemClick(e, file)}
              className={`w-full p-2 flex items-center text-left file-item ${getFileItemClass(file, highlightedFiles, selectedFiles)}`}
            >
              <FontAwesomeIcon
                icon={file.isDirectory ? faFolder : getFileIcon(file.name)}
                className={`mr-3 ${file.isDirectory ? 'text-blue-500' : 'text-gray-500'}`}
              />
              {file.isDirectory ? (
                <span className="break-all font-mono">{file.name}</span>
              ) : (
                <FileNameWithCursor
                  fileName={file.name}
                  startIndex={showCursor && selectedFiles.has(file.name) ? startIndex : null}
                  endIndex={showCursor && selectedFiles.has(file.name) ? endIndex : null}
                />
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default FileList;