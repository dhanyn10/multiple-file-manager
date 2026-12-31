import { getDuplicateFileParts } from '../lib/fileUtils';

interface ActionPreviewProps {
  selectedFiles: Set<string>;
  selectedAction: string;
  actionFrom: string;
  actionTo: string;
  startIndex: string;
  endIndex: string;
}

function getDuplicateStatus(file: string, selectedFiles: Set<string>): string {
  const parsed = getDuplicateFileParts(file);
  if (!parsed) return 'Will be kept';

  const { fullBaseName } = parsed;
  if (file !== fullBaseName && selectedFiles.has(fullBaseName)) {
    return 'Will be deleted';
  }
  return 'Will be kept';
}

function getRenameByIndexName(
  file: string,
  actionTo: string,
  startIndex: string,
  endIndex: string,
): string {
  const start = Number.parseInt(startIndex, 10);
  const end = endIndex !== '' ? Number.parseInt(endIndex, 10) : start + 1;
  if (Number.isNaN(start) || Number.isNaN(end) || start >= end) {
    return file;
  }

  const lastDotIndex = file.lastIndexOf('.');
  let effectiveEnd = end;
  if (lastDotIndex > start && end > lastDotIndex) {
    effectiveEnd = lastDotIndex;
  }
  return file.slice(0, start) + actionTo + file.slice(effectiveEnd);
}

function getInsertAtIndexName(file: string, actionTo: string, startIndex: string): string {
  const insertIndex = Number.parseInt(startIndex, 10);
  if (Number.isNaN(insertIndex)) return file;
  return file.slice(0, insertIndex) + actionTo + file.slice(insertIndex);
}

function getNewName(
  file: string,
  selectedFiles: Set<string>,
  selectedAction: string,
  actionFrom: string,
  actionTo: string,
  startIndex: string,
  endIndex: string,
): [string, string] {
  if (selectedAction === 'delete-duplicated') {
    return [file, getDuplicateStatus(file, selectedFiles)];
  }
  if (selectedAction === 'rename' && actionFrom) {
    return [file.replace(actionFrom, actionTo), ''];
  }
  if (selectedAction === 'rename-by-index' && startIndex !== '') {
    return [getRenameByIndexName(file, actionTo, startIndex, endIndex), ''];
  }
  if (selectedAction === 'insert-at-index' && startIndex !== '') {
    return [getInsertAtIndexName(file, actionTo, startIndex), ''];
  }
  return [file, ''];
}

function getStatusCellClass(status: string, newName: string, file: string): string {
  if (status === 'Will be deleted') {
    return 'text-red-500 font-semibold';
  }
  if (status) {
    return 'text-green-600';
  }
  if (newName !== file) {
    return 'text-blue-500 font-semibold';
  }
  return '';
}

const ActionPreview = ({ selectedFiles, selectedAction, actionFrom, actionTo, startIndex, endIndex }: ActionPreviewProps) => {
  const previewColumnLabel = selectedAction === 'delete-duplicated' ? 'Status' : 'New Name';

  return (
    <table className="w-full text-sm text-left text-slate-500 table-fixed">
      <thead className="text-xs text-slate-700 uppercase bg-slate-100 sticky top-0">
        <tr>
          <th scope="col" className="px-4 py-2">Original Name</th>
          <th scope="col" className="px-4 py-2">{previewColumnLabel}</th>
        </tr>
      </thead>
      <tbody>
        {Array.from(selectedFiles).map(file => {
          const [newName, status] = getNewName(file, selectedFiles, selectedAction, actionFrom, actionTo, startIndex, endIndex);
          return (
            <tr key={file} className="bg-white border-b border-slate-200/60 hover:bg-slate-50">
              <td className="px-4 py-2 font-medium text-slate-900 break-all">{file}</td>
              <td className={`px-4 py-2 break-all ${getStatusCellClass(status, newName, file)}`}>{status || newName}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
};

export default ActionPreview;
