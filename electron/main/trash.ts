import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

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
