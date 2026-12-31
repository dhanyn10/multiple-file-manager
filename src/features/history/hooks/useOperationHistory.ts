import { useState, useEffect, useRef, useCallback } from 'react';
import type { RenameOperation } from '../../../shared/types';
import type { BulkOperationResult } from '../../../shared/ipc/contract';

const getErrorMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));

const formatOperationError = (label: string, result: BulkOperationResult): string => {
    const succeededCount = result.results.filter(item => item.success).length;
    const failedItem = result.results.find(item => !item.success);
    const detail = result.error || failedItem?.error || 'Unknown error';
    const partial = succeededCount > 0
        ? ` (${succeededCount} item(s) succeeded before the operation failed)`
        : '';
    return `${label} failed: ${detail}${partial}`;
};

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
    const [isBusy, setIsBusy] = useState(false);
    const [operationError, setOperationError] = useState<string | null>(null);
    const busyRef = useRef(false);

    const clearOperationError = useCallback(() => setOperationError(null), []);

    const withBusy = useCallback(async <T,>(label: string, task: () => Promise<T>): Promise<T | null> => {
        if (busyRef.current) return null;
        busyRef.current = true;
        setIsBusy(true);
        setOperationError(null);
        try {
            return await task();
        } catch (err) {
            const message = `${label} failed: ${getErrorMessage(err)}`;
            console.error(message, err);
            setOperationError(message);
            return null;
        } finally {
            busyRef.current = false;
            setIsBusy(false);
        }
    }, []);

    const runBulkOperation = useCallback(async (
        label: string,
        task: () => Promise<BulkOperationResult>,
    ): Promise<BulkOperationResult | null> => {
        const result = await withBusy(label, task);
        if (!result) return null;
        if (!result.success) {
            const message = formatOperationError(label, result);
            console.error(message, result);
            setOperationError(message);
        }
        return result;
    }, [withBusy]);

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

        const result = await runBulkOperation('Rename', () => window.mfm.actions.rename(directory, operations));
        if (!result) return;

        const succeededCount = result.results.filter(item => item.success).length;
        const succeededOperations = operations.slice(0, succeededCount);
        if (succeededOperations.length === 0) return;

        setUndoStack(prev => [...succeededOperations, ...prev]);
        setRedoStack([]);
        const newNames = new Set(succeededOperations.map(op => op.newName));
        setRecentlyRenamed(newNames);
        setIsHistorySidebarOpen(true);
        onOperationComplete();
    };

    const handleExecuteDelete = async (operations: { fileName: string; timestamp: string }[]) => {
        if (operations.length === 0) return;

        const filesToDelete = operations.map(op => op.fileName);
        const result = await runBulkOperation('Delete', () => window.mfm.actions.deleteFiles(directory, filesToDelete));
        if (!result) return;

        const succeededResults = result.results.filter(item => item.success);
        const succeededNames = new Set(succeededResults.map(item => item.item));
        if (succeededResults.length === 0) return;

        const undoOps: RenameOperation[] = succeededResults.map(item => {
            const timestamp = item.timestamp ?? operations.find(op => op.fileName === item.item)?.timestamp ?? new Date().toISOString();
            return {
                originalName: item.item,
                newName: `DELETED_${timestamp}`,
                timestamp,
            };
        });

        setUndoStack(prev => [...undoOps, ...prev]);
        setRedoStack([]);
        setRecentlyRenamed(new Set());
        setIsHistorySidebarOpen(true);

        const newSelectedFiles = new Set(selectedFiles);
        succeededNames.forEach(file => newSelectedFiles.delete(file));
        setSelectedFiles(newSelectedFiles);
        setLastSelectedFile(null);
        onOperationComplete();
    };

    const handleUndo = async (operationToUndo: RenameOperation) => {
        const newUndoStack = undoStack.filter(op => op.timestamp !== operationToUndo.timestamp);
        if (newUndoStack.length === undoStack.length) return;

        const result = await runBulkOperation('Undo', () => {
            if (operationToUndo.newName.startsWith('DELETED_')) {
                return window.mfm.actions.restore(directory, [operationToUndo.originalName]);
            }
            const reversedOp: RenameOperation = {
                originalName: operationToUndo.newName,
                newName: operationToUndo.originalName,
                timestamp: new Date().toISOString()
            };
            return window.mfm.actions.rename(directory, [reversedOp]);
        });
        if (!result?.success) return;

        setUndoStack(newUndoStack);
        setRedoStack(prev => [operationToUndo, ...prev]);
        onOperationComplete();
    };

    const handleRedo = async (operationToRedo: RenameOperation) => {
        const newRedoStack = redoStack.filter(op => op.timestamp !== operationToRedo.timestamp);
        if (newRedoStack.length === redoStack.length) return;

        const result = await runBulkOperation('Redo', () => {
            if (operationToRedo.newName.startsWith('DELETED_')) {
                return window.mfm.actions.deleteFiles(directory, [operationToRedo.originalName]);
            }
            return window.mfm.actions.rename(directory, [operationToRedo]);
        });
        if (!result?.success) return;

        setRedoStack(newRedoStack);
        setUndoStack(prev => [operationToRedo, ...prev]);
        onOperationComplete();
    };

    const handleClearHistory = async () => {
        const result = await withBusy('Clear history', () => window.mfm.history.clearRenameHistory());
        if (!result) return;
        if (!result.success) {
            setOperationError(`Clear history failed: ${result.error ?? 'Unknown error'}`);
            return;
        }
        setUndoStack([]);
        setRedoStack([]);
    };

    return {
        undoStack, setUndoStack,
        redoStack, setRedoStack,
        isBusy, operationError, clearOperationError,
        handleExecuteRename, handleExecuteDelete,
        handleUndo, handleRedo, handleClearHistory,
    };
};
