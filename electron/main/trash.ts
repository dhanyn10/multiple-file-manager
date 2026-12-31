import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { RenameOperation } from '../../src/shared/types';

export const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
export const MAX_TRASH_ENTRIES = 200;

export interface TrashEntry {
  id: string;
  originalName: string;
  originalDirectory: string;
  trashPath: string;
  deletedAt: string;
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
 * Moves a path to a new location, falling back to copy + delete when the
 * source and destination are on different filesystems (EXDEV).
 */
export async function movePath(sourcePath: string, destinationPath: string): Promise<void> {
  try {
    await fs.promises.rename(sourcePath, destinationPath);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EXDEV') {
      throw err;
    }
    await fs.promises.cp(sourcePath, destinationPath, {
      recursive: true,
      force: false,
      errorOnExist: true,
    });
    await fs.promises.rm(sourcePath, { recursive: true, force: false });
  }
}

export async function moveFileToAppTrash(
  trashDirectory: string,
  sourcePath: string,
  originalDirectory: string,
  originalName: string,
): Promise<TrashEntry> {
  await fs.promises.mkdir(trashDirectory, { recursive: true });
  const id = randomUUID();
  const trashPath = path.join(trashDirectory, id);
  await movePath(sourcePath, trashPath);

  return {
    id,
    originalName,
    originalDirectory,
    trashPath,
    deletedAt: new Date().toISOString(),
  };
}

export async function restoreTrashEntry(entry: TrashEntry, targetPath: string): Promise<void> {
  if (await pathExists(targetPath)) {
    throw new Error(`Cannot restore "${entry.originalName}": a file with that name already exists`);
  }
  await movePath(entry.trashPath, targetPath);
}

/**
 * Returns the index of the most recent trash entry matching the directory and
 * original file name, or -1 when no matching entry exists.
 */
export function findLatestTrashEntryIndex(
  entries: TrashEntry[],
  directory: string,
  fileName: string,
): number {
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (entry.originalDirectory === directory && entry.originalName === fileName) {
      return i;
    }
  }
  return -1;
}

function normalizedPathKey(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function isInsideDirectory(directory: string, targetPath: string): boolean {
  const relative = path.relative(path.resolve(directory), path.resolve(targetPath));
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

export interface TrashPruneResult {
  keptEntries: TrashEntry[];
  removedEntries: TrashEntry[];
  removedFileCount: number;
}

/**
 * Removes expired trash entries, entries whose files are missing, excess
 * entries beyond the limit, and orphan files in the trash directory.
 */
export async function pruneTrashEntries(
  trashDirectory: string,
  entries: TrashEntry[],
  now = Date.now(),
  retentionMs = TRASH_RETENTION_MS,
  maxEntries = MAX_TRASH_ENTRIES,
): Promise<TrashPruneResult> {
  const keptEntries: TrashEntry[] = [];
  const removedEntries: TrashEntry[] = [];
  const sortedEntries = [...entries].sort((a, b) => Date.parse(b.deletedAt) - Date.parse(a.deletedAt));

  for (const entry of sortedEntries) {
    const deletedAt = Date.parse(entry.deletedAt);
    const isExpired = !Number.isFinite(deletedAt) || now - deletedAt > retentionMs;
    if (isExpired || !(await pathExists(entry.trashPath))) {
      removedEntries.push(entry);
    } else {
      keptEntries.push(entry);
    }
  }

  while (keptEntries.length > maxEntries) {
    const dropped = keptEntries.pop();
    if (dropped) removedEntries.push(dropped);
  }

  const filesToRemove = new Set<string>();
  const keptPathKeys = new Set(keptEntries.map(entry => normalizedPathKey(entry.trashPath)));
  for (const entry of removedEntries) {
    if (isInsideDirectory(trashDirectory, entry.trashPath)) {
      filesToRemove.add(path.resolve(entry.trashPath));
    }
  }

  if (await pathExists(trashDirectory)) {
    const dirents = await fs.promises.readdir(trashDirectory, { withFileTypes: true });
    for (const dirent of dirents) {
      const fullPath = path.join(trashDirectory, dirent.name);
      if (!keptPathKeys.has(normalizedPathKey(fullPath))) {
        filesToRemove.add(path.resolve(fullPath));
      }
    }
  }

  for (const filePath of filesToRemove) {
    await fs.promises.rm(filePath, { recursive: true, force: true });
  }

  return { keptEntries, removedEntries, removedFileCount: filesToRemove.size };
}

export function addDeleteHistoryEntries(
  history: RenameOperation[],
  entries: TrashEntry[],
): RenameOperation[] {
  const updatedHistory = [...history];
  for (const entry of entries) {
    updatedHistory.unshift({
      originalName: entry.originalName,
      newName: `DELETED_${entry.deletedAt}`,
      timestamp: entry.deletedAt,
    });
  }
  return updatedHistory;
}

export function removeHistoryEntriesForTrash(
  history: RenameOperation[],
  entries: TrashEntry[],
): RenameOperation[] {
  if (entries.length === 0) return history;
  const removedKeys = new Set(
    entries.map(entry => `${entry.originalName}\u0000DELETED_${entry.deletedAt}`),
  );
  return history.filter(operation => !removedKeys.has(`${operation.originalName}\u0000${operation.newName}`));
}
