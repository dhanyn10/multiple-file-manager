import fs from 'node:fs';
import type { RenameOperation } from '../../src/shared/types';
import { isSafeFileName, parseRenameOperation, resolveSafeChildPath } from './security';
import { findLatestTrashEntryIndex, type TrashEntry } from './trash';

export interface RenamePlanItem {
  operation: RenameOperation;
  oldPath: string;
  newPath: string;
}

export interface DeletePlanItem {
  fileName: string;
  fullPath: string;
}

export interface RestorePlanItem {
  fileName: string;
  targetPath: string;
  entry: TrashEntry;
}

function isCaseInsensitivePlatform(): boolean {
  return process.platform === 'win32' || process.platform === 'darwin';
}

function normalizePathKey(targetPath: string): string {
  return isCaseInsensitivePlatform() ? targetPath.toLowerCase() : targetPath;
}

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await fs.promises.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Validates every rename before modifying the filesystem. Fails fast when a
 * source is missing, targets collide, or a target already exists.
 */
export async function buildRenamePlan(directory: string, operations: unknown): Promise<RenamePlanItem[]> {
  if (!Array.isArray(operations)) {
    throw new TypeError('Invalid rename operations');
  }

  const plan: RenamePlanItem[] = [];
  const sourceKeys = new Set<string>();
  const targetKeys = new Set<string>();

  for (const rawOperation of operations) {
    const operation = parseRenameOperation(rawOperation);
    const oldPath = resolveSafeChildPath(directory, operation.originalName);
    const newPath = resolveSafeChildPath(directory, operation.newName);
    const oldKey = normalizePathKey(oldPath);
    const newKey = normalizePathKey(newPath);

    if (sourceKeys.has(oldKey)) {
      throw new Error(`Duplicate source file: ${operation.originalName}`);
    }
    sourceKeys.add(oldKey);

    if (targetKeys.has(newKey)) {
      throw new Error(`Duplicate target file name: ${operation.newName}`);
    }
    targetKeys.add(newKey);

    if (!(await pathExists(oldPath))) {
      throw new Error(`Source file not found: ${operation.originalName}`);
    }

    // Case-only renames resolve to the same file and must be allowed.
    if (oldKey !== newKey && await pathExists(newPath)) {
      throw new Error(`Target file already exists: ${operation.newName}`);
    }

    plan.push({ operation, oldPath, newPath });
  }

  return plan;
}

export async function buildDeletePlan(directory: string, filesToDelete: unknown): Promise<DeletePlanItem[]> {
  if (!Array.isArray(filesToDelete)) {
    throw new TypeError('Invalid file list');
  }

  const plan: DeletePlanItem[] = [];
  const seenKeys = new Set<string>();

  for (const fileName of filesToDelete) {
    if (!isSafeFileName(fileName)) {
      throw new TypeError('Invalid file name');
    }
    const fullPath = resolveSafeChildPath(directory, fileName);
    const pathKey = normalizePathKey(fullPath);

    if (seenKeys.has(pathKey)) {
      throw new Error(`Duplicate file name: ${fileName}`);
    }
    seenKeys.add(pathKey);

    if (!(await pathExists(fullPath))) {
      throw new Error(`File not found: ${fileName}`);
    }

    plan.push({ fileName, fullPath });
  }

  return plan;
}

export async function buildRestorePlan(
  directory: string,
  filesToRestore: unknown,
  trashEntries: TrashEntry[],
): Promise<RestorePlanItem[]> {
  if (!Array.isArray(filesToRestore)) {
    throw new TypeError('Invalid file list');
  }

  const plan: RestorePlanItem[] = [];
  const seenKeys = new Set<string>();

  for (const fileName of filesToRestore) {
    if (!isSafeFileName(fileName)) {
      throw new TypeError('Invalid file name');
    }
    const targetPath = resolveSafeChildPath(directory, fileName);
    const pathKey = normalizePathKey(targetPath);

    if (seenKeys.has(pathKey)) {
      throw new Error(`Duplicate file name: ${fileName}`);
    }
    seenKeys.add(pathKey);

    const entryIndex = findLatestTrashEntryIndex(trashEntries, directory, fileName);
    if (entryIndex === -1) {
      throw new Error(`File not found in trash: ${fileName}`);
    }

    const entry = trashEntries[entryIndex];
    if (!(await pathExists(entry.trashPath))) {
      throw new Error(`Trash file missing for: ${fileName}`);
    }
    if (await pathExists(targetPath)) {
      throw new Error(`Cannot restore "${fileName}": a file with that name already exists`);
    }

    plan.push({ fileName, targetPath, entry });
  }

  return plan;
}
