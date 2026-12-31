import fs from 'node:fs';
import type { BulkOperationItemResult, BulkOperationResult } from '../../src/shared/ipc/contract';
import type { RenameOperation } from '../../src/shared/types';
import { getErrorMessage } from './security';
import {
  buildDeletePlan,
  buildRenamePlan,
  buildRestorePlan,
  type DeletePlanItem,
  type RenamePlanItem,
  type RestorePlanItem,
} from './operations';
import { moveFileToAppTrash, restoreTrashEntry, type TrashEntry } from './trash';

interface BulkPlanOptions<TItem> {
  buildPlan: () => Promise<TItem[]>;
  executeItem: (item: TItem, results: BulkOperationItemResult[]) => Promise<void>;
  toFailure: (item: TItem, error: string) => BulkOperationItemResult;
}

async function executeBulkPlan<TItem>(options: BulkPlanOptions<TItem>): Promise<BulkOperationResult> {
  const results: BulkOperationItemResult[] = [];
  let plan: TItem[] = [];

  try {
    plan = await options.buildPlan();
    for (const item of plan) {
      await options.executeItem(item, results);
    }
    return { success: true, results };
  } catch (err) {
    const error = getErrorMessage(err);
    const failed = plan[results.length];
    if (failed) {
      results.push(options.toFailure(failed, error));
    }
    return { success: false, error, results };
  }
}

export interface RenameExecutionResult {
  result: BulkOperationResult;
  completedOperations: RenameOperation[];
}

export async function executeRenameBulk(directory: string, operations: unknown): Promise<RenameExecutionResult> {
  const completedOperations: RenameOperation[] = [];
  const result = await executeBulkPlan<RenamePlanItem>({
    buildPlan: () => buildRenamePlan(directory, operations),
    executeItem: async ({ operation, oldPath, newPath }, results) => {
      await fs.promises.rename(oldPath, newPath);
      completedOperations.push({ ...operation, timestamp: new Date().toISOString() });
      results.push({ item: operation.originalName, target: operation.newName, success: true });
    },
    toFailure: (failed, error) => ({
      item: failed.operation.originalName,
      target: failed.operation.newName,
      success: false,
      error,
    }),
  });
  return { result, completedOperations };
}

export interface DeleteExecutionResult {
  result: BulkOperationResult;
  trashEntries: TrashEntry[];
}

export async function executeDeleteBulk(
  directory: string,
  filesToDelete: unknown,
  trashDirectory: string,
  existingTrashEntries: TrashEntry[],
): Promise<DeleteExecutionResult> {
  const trashEntries = [...existingTrashEntries];
  const result = await executeBulkPlan<DeletePlanItem>({
    buildPlan: () => buildDeletePlan(directory, filesToDelete),
    executeItem: async ({ fileName, fullPath }, results) => {
      const trashEntry = await moveFileToAppTrash(trashDirectory, fullPath, directory, fileName);
      trashEntries.push(trashEntry);
      results.push({ item: fileName, success: true, timestamp: trashEntry.deletedAt });
    },
    toFailure: (failed, error) => ({
      item: failed.fileName,
      success: false,
      error,
    }),
  });
  return { result, trashEntries };
}

export interface RestoreExecutionResult {
  result: BulkOperationResult;
  trashEntries: TrashEntry[];
}

export async function executeRestoreBulk(
  directory: string,
  filesToRestore: unknown,
  existingTrashEntries: TrashEntry[],
): Promise<RestoreExecutionResult> {
  const trashEntries = [...existingTrashEntries];
  const result = await executeBulkPlan<RestorePlanItem>({
    buildPlan: () => buildRestorePlan(directory, filesToRestore, trashEntries),
    executeItem: async ({ fileName, targetPath, entry }, results) => {
      await restoreTrashEntry(entry, targetPath);
      const entryIndex = trashEntries.indexOf(entry);
      if (entryIndex !== -1) trashEntries.splice(entryIndex, 1);
      results.push({ item: fileName, success: true });
    },
    toFailure: (failed, error) => ({
      item: failed.fileName,
      success: false,
      error,
    }),
  });
  return { result, trashEntries };
}
