import { forwardRef, useImperativeHandle } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faUndo, faRedo, faTrash, faTimes } from '@fortawesome/free-solid-svg-icons';
import SidebarResizer from '../../../shared/ui/SidebarResizer';
import type { RenameOperation } from '../../../shared/types';
import { useResizableSidebar } from '../../../shared/lib/useResizableSidebar';

interface HistoryRowProps {
  readonly operation: RenameOperation;
  readonly actionType: 'undo' | 'redo';
  readonly isBusy: boolean;
  readonly onAction: (operation: RenameOperation) => void;
}

function HistoryRow({ operation, actionType, isBusy, onAction }: HistoryRowProps) {
  const isUndo = actionType === 'undo';
  const actionLabel = isUndo ? 'Undo rename' : 'Redo rename';
  const actionIcon = isUndo ? faUndo : faRedo;
  const actionOverlay = (
    <div className="absolute inset-0 flex items-center justify-center bg-slate-50/80 opacity-0 group-hover/item:opacity-100 transition-opacity">
      <button
        type="button"
        onClick={() => onAction(operation)}
        disabled={isBusy}
        className={`text-slate-500 disabled:opacity-50 disabled:cursor-not-allowed ${isUndo ? 'hover:text-blue-600' : 'hover:text-red-600'}`}
        title={actionLabel}
      >
        <FontAwesomeIcon icon={actionIcon} size="lg" />
      </button>
    </div>
  );

  return (
    <tr className={`bg-white border-b border-slate-200/60 group/item ${isUndo ? '' : 'opacity-60'}`}>
      {isUndo ? (
        <td className="px-4 py-2 font-medium text-slate-900 break-all">{operation.originalName}</td>
      ) : (
        <td className="px-4 py-2 font-medium text-slate-500 break-all relative">
          <div className="flex items-center">
            <span>{operation.originalName}</span>
          </div>
          {actionOverlay}
        </td>
      )}
      {isUndo ? (
        <td className="px-4 py-2 break-all text-green-600 font-semibold relative">
          <span>{operation.newName}</span>
          {actionOverlay}
        </td>
      ) : (
        <td className="px-4 py-2 font-medium text-slate-500 break-all relative">
          <span>{operation.newName}</span>
        </td>
      )}
    </tr>
  );
}

interface HistorySidebarProps {
  undoStack: RenameOperation[];
  redoStack: RenameOperation[];
  onClose: () => void;
  onUndo: (operation: RenameOperation) => void;
  onRedo: (operation: RenameOperation) => void;
  onClearHistory: () => void;
  isBusy?: boolean;
  otherSidebarOpen: boolean;
  onResizeMove: (direction: 'left' | 'right') => void;
  onResizeStart: () => void;
  onResizeEnd: () => void;
  showResizeButtons: boolean;
  onCloseResizeButtons: () => void;
  onResizeCloseHover: (isHovered: boolean) => void;
}

export interface HistorySidebarRef {
  setWidth: (width: number) => void;
  getWidth: () => number;
}

const HistorySidebar = forwardRef<HistorySidebarRef, HistorySidebarProps>((props, ref) => {
  const { otherSidebarOpen, onResizeMove, onResizeStart, onResizeEnd, undoStack, redoStack, onClose, onUndo, onRedo, onClearHistory, isBusy = false, showResizeButtons, onCloseResizeButtons, onResizeCloseHover } = props;

  const { sidebarWidth, setSidebarWidth, handleMouseDown } = useResizableSidebar({
    initialWidth: 384,
    minWidth: 320,
    otherSidebarOpen: otherSidebarOpen,
    onResizeMove: onResizeMove,
    onResizeStart: onResizeStart,
    onResizeEnd: onResizeEnd,
  });

  useImperativeHandle(ref, () => ({
    setWidth: (newWidth: number) => setSidebarWidth(Math.max(newWidth, 320)),
    getWidth: () => sidebarWidth,
  }));

  return (
    <aside
      className="bg-slate-50 border-l border-slate-200 flex flex-col h-full relative select-none"
      style={{ width: `${sidebarWidth}px` }}
    >
      <SidebarResizer
        ariaLabel="Resize history sidebar"
        showResizeButtons={showResizeButtons}
        onMouseDown={handleMouseDown}
        onResizeByKeyboard={(delta) => setSidebarWidth(current => Math.max(current + delta, 320))}
        onCloseResizeButtons={onCloseResizeButtons}
        onResizeCloseHover={onResizeCloseHover}
      />
      <div className="flex justify-between items-center p-4 border-b border-slate-200 flex-shrink-0">
        <div className="flex items-center space-x-2">
          <h3 className="text-lg font-semibold text-slate-900">Activity History</h3>
          <button
            onClick={onClearHistory}
            disabled={isBusy}
            className="text-slate-400 bg-transparent hover:bg-slate-200 hover:text-slate-900 rounded-lg text-sm p-1.5 inline-flex items-center disabled:opacity-50 disabled:cursor-not-allowed"
            title="Clear history"
            aria-label="Clear history"
          >
            <FontAwesomeIcon icon={faTrash} />
          </button>
        </div>
        <button
          onClick={onClose}
          className="text-slate-400 bg-transparent hover:bg-slate-200 hover:text-slate-900 rounded-lg text-sm p-1.5 ml-auto inline-flex items-center"
          aria-label="Close history sidebar"
        > 
          <FontAwesomeIcon icon={faTimes} className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-grow overflow-y-auto p-4">
        {undoStack.length === 0 && redoStack.length === 0 ? (
          <p className="text-slate-500">No activities yet.</p>
        ) : (
          <div className="overflow-y-auto">
            <table className="w-full text-sm text-left text-slate-500 table-fixed">
              <thead className="text-xs text-slate-700 uppercase bg-slate-100 sticky top-0">
                <tr>
                  <th scope="col" className="px-4 py-2">Original Name</th>
                  <th scope="col" className="px-4 py-2">New Name</th>
                </tr>
              </thead>
              <tbody>
                {/* Displaying items that can be redone */}
                {redoStack.map((op, index) => (
                  <HistoryRow
                    key={`redo-${op.originalName}-${op.newName}-${index}`}
                    operation={op}
                    actionType="redo"
                    isBusy={isBusy}
                    onAction={onRedo}
                  />
                ))}
                {/* Displaying items that can be undone */}
                {undoStack.map((op, index) => (
                  <HistoryRow
                    key={`undo-${op.originalName}-${op.newName}-${index}`}
                    operation={op}
                    actionType="undo"
                    isBusy={isBusy}
                    onAction={onUndo}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </aside>
  );
});

export default HistorySidebar;