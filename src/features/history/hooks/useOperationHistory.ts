import { useState, useEffect } from 'react';
import type { RenameOperation } from '../../../shared/types';

export const useOperationHistory = (
    directory: string,
    selectedFiles: Set<string>,
    setSelectedFiles: (files: Set<string>) => void,
    setLastSelectedFile: (file: string | null) => void,
    setRecentlyRenamed: (files: Set<string>) => void,
    setIsHistorySidebarOpen: (isOpen: boolean) => void,
    onOperationComplete: () => void,
) => {
    const [undoStack, setUndoStack] = useState<RenameOperation[]>([]);
    const [redoStack, setRedoStack] = useState<RenameOperation[]>([]);

    useEffect(() => {
        const fetchHistory = async () => {
            const savedHistory = await window.mfm.history.getRenameHistory();
            if (Array.isArray(savedHistory)) {
                setUndoStack(savedHistory as RenameOperation[]);
                setRedoStack([]);
            }
        };
        void fetchHistory();
    }, []);

    const handleExecuteRename = async (operations: RenameOperation[]) => {
        if (operations.length === 0) return;

        const result = await window.mfm.actions.rename(directory, operations);
        if (!result.success) {
            console.error('Rename failed:', result.error);
            return;
        }

        setUndoStack(prev => [...operations, ...prev]);
        setRedoStack([]);
        const newNames = new Set(operations.map(op => op.newName));
        setRecentlyRenamed(newNames);
        setIsHistorySidebarOpen(true);
        onOperationComplete();
    };

    const handleExecuteDelete = async (operations: { fileName: string; timestamp: string }[]) => {
        if (operations.length === 0) return;

        const filesToDelete = operations.map(op => op.fileName);
        const result = await window.mfm.actions.deleteFiles(directory, filesToDelete);
        if (!result.success) {
            console.error('Delete failed:', result.error);
            return;
        }

        const undoOps: RenameOperation[] = operations.map(op => ({
            originalName: op.fileName,
            newName: `DELETED_${op.timestamp}`,
            timestamp: op.timestamp,
        }));

        setUndoStack(prev => [...undoOps, ...prev]);
        setRedoStack([]);
        setRecentlyRenamed(new Set());
        setIsHistorySidebarOpen(true);

        const newSelectedFiles = new Set(selectedFiles);
        filesToDelete.forEach(file => newSelectedFiles.delete(file));
        setSelectedFiles(newSelectedFiles);
        setLastSelectedFile(null);
        onOperationComplete();
    };

    const handleUndo = async (operationToUndo: RenameOperation) => {
        const newUndoStack = undoStack.filter(op => op.timestamp !== operationToUndo.timestamp);
        if (newUndoStack.length === undoStack.length) return;

        let result;
        if (operationToUndo.newName.startsWith('DELETED_')) {
            result = await window.mfm.actions.restore(directory, [operationToUndo.originalName]);
        } else {
            const reversedOp: RenameOperation = {
                originalName: operationToUndo.newName,
                newName: operationToUndo.originalName,
                timestamp: new Date().toISOString()
            };
            result = await window.mfm.actions.rename(directory, [reversedOp]);
        }

        if (!result.success) {
            console.error('Undo failed:', result.error);
            return;
        }

        setUndoStack(newUndoStack);
        setRedoStack(prev => [operationToUndo, ...prev]);
        onOperationComplete();
    };

    const handleRedo = async (operationToRedo: RenameOperation) => {
        const newRedoStack = redoStack.filter(op => op.timestamp !== operationToRedo.timestamp);
        if (newRedoStack.length === redoStack.length) return;

        let result;
        if (operationToRedo.newName.startsWith('DELETED_')) {
            result = await window.mfm.actions.deleteFiles(directory, [operationToRedo.originalName]);
        } else {
            result = await window.mfm.actions.rename(directory, [operationToRedo]);
        }

        if (!result.success) {
            console.error('Redo failed:', result.error);
            return;
        }

        setRedoStack(newRedoStack);
        setUndoStack(prev => [operationToRedo, ...prev]);
        onOperationComplete();
    };

    const handleClearHistory = async () => {
        const result = await window.mfm.history.clearRenameHistory();
        if (result.success) {
            setUndoStack([]);
            setRedoStack([]);
        }
    };

    return {
        undoStack, setUndoStack,
        redoStack, setRedoStack,
        handleExecuteRename, handleExecuteDelete,
        handleUndo, handleRedo, handleClearHistory,
    };
};
