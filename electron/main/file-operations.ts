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

export interface RenameExecutionResult {
  result: BulkOperationResult;
  completedOperations: RenameOperation[];
}

export async function executeRenameBulk(directory: string, operations: unknown): Promise<RenameExecutionResult> {
  const results: BulkOperationItemResult[] = [];
  const completedOperations: RenameOperation[] = [];
  let plan: RenamePlanItem[] = [];

  try {
    plan = await buildRenamePlan(directory, operations);
    for (const { operation, oldPath, newPath } of plan) {
      await fs.promises.rename(oldPath, newPath);
      completedOperations.push({ ...operation, timestamp: new Date().toISOString() });
      results.push({ item: operation.originalName, target: operation.newName, success: true });
    }
    return { result: { success: true, results }, completedOperations };
  } catch (err) {
    const failed = plan[results.length];
    if (failed) {
      results.push({
        item: failed.operation.originalName,
        target: failed.operation.newName,
        success: false,
        error: getErrorMessage(err),
      });
    }
    return {
      result: { success: false, error: getErrorMessage(err), results },
      completedOperations,
    };
  }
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
  const results: BulkOperationItemResult[] = [];
  const trashEntries = [...existingTrashEntries];
  let plan: DeletePlanItem[] = [];

  try {
    plan = await buildDeletePlan(directory, filesToDelete);
    for (const { fileName, fullPath } of plan) {
      const trashEntry = await moveFileToAppTrash(trashDirectory, fullPath, directory, fileName);
      trashEntries.push(trashEntry);
      results.push({ item: fileName, success: true });
    }
    return { result: { success: true, results }, trashEntries };
  } catch (err) {
    const failed = plan[results.length];
    if (failed) {
      results.push({ item: failed.fileName, success: false, error: getErrorMessage(err) });
    }
    return {
      result: { success: false, error: getErrorMessage(err), results },
      trashEntries,
    };
  }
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
  const results: BulkOperationItemResult[] = [];
  const trashEntries = [...existingTrashEntries];
  let plan: RestorePlanItem[] = [];

  try {
    plan = await buildRestorePlan(directory, filesToRestore, trashEntries);
    for (const { fileName, targetPath, entry } of plan) {
      await restoreTrashEntry(entry, targetPath);
      const entryIndex = trashEntries.indexOf(entry);
      if (entryIndex !== -1) trashEntries.splice(entryIndex, 1);
      results.push({ item: fileName, success: true });
    }
    return { result: { success: true, results }, trashEntries };
  } catch (err) {
    const failed = plan[results.length];
    if (failed) {
      results.push({ item: failed.fileName, success: false, error: getErrorMessage(err) });
    }
    return {
      result: { success: false, error: getErrorMessage(err), results },
      trashEntries,
    };
  }
}
