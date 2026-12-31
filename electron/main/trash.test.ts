import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  findLatestTrashEntryIndex,
  moveFileToAppTrash,
  restoreTrashEntry,
  type TrashEntry,
} from './trash';

async function exists(targetPath: string): Promise<boolean> {
  try {
    await fs.promises.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

describe('app-managed trash', () => {
  let tempRoot: string;
  let workspaceDir: string;
  let trashDir: string;

  beforeEach(async () => {
    tempRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mfm-trash-'));
    workspaceDir = path.join(tempRoot, 'workspace');
    trashDir = path.join(tempRoot, 'app-trash');
    await fs.promises.mkdir(workspaceDir, { recursive: true });
  });

  afterEach(async () => {
    await fs.promises.rm(tempRoot, { recursive: true, force: true });
  });

  it('moves a file to app trash and restores its original content', async () => {
    const sourcePath = path.join(workspaceDir, 'file.txt');
    await fs.promises.writeFile(sourcePath, 'original content');

    const entry = await moveFileToAppTrash(trashDir, sourcePath, workspaceDir, 'file.txt');

    expect(await exists(sourcePath)).toBe(false);
    expect(await fs.promises.readFile(entry.trashPath, 'utf8')).toBe('original content');

    await restoreTrashEntry(entry, sourcePath);

    expect(await fs.promises.readFile(sourcePath, 'utf8')).toBe('original content');
    expect(await exists(entry.trashPath)).toBe(false);
  });

  it('refuses to overwrite an existing file when restoring', async () => {
    const sourcePath = path.join(workspaceDir, 'file.txt');
    await fs.promises.writeFile(sourcePath, 'old content');
    const entry = await moveFileToAppTrash(trashDir, sourcePath, workspaceDir, 'file.txt');
    await fs.promises.writeFile(sourcePath, 'new content');

    await expect(restoreTrashEntry(entry, sourcePath)).rejects.toThrow('already exists');
    expect(await fs.promises.readFile(sourcePath, 'utf8')).toBe('new content');
    expect(await exists(entry.trashPath)).toBe(true);
  });

  it('finds the most recent trash entry for a directory and file name', () => {
    const entries: TrashEntry[] = [
      {
        id: '1',
        originalName: 'file.txt',
        originalDirectory: workspaceDir,
        trashPath: path.join(trashDir, '1'),
        deletedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: '2',
        originalName: 'other.txt',
        originalDirectory: workspaceDir,
        trashPath: path.join(trashDir, '2'),
        deletedAt: '2026-01-02T00:00:00.000Z',
      },
      {
        id: '3',
        originalName: 'file.txt',
        originalDirectory: workspaceDir,
        trashPath: path.join(trashDir, '3'),
        deletedAt: '2026-01-03T00:00:00.000Z',
      },
    ];

    expect(findLatestTrashEntryIndex(entries, workspaceDir, 'file.txt')).toBe(2);
    expect(findLatestTrashEntryIndex(entries, workspaceDir, 'missing.txt')).toBe(-1);
    expect(findLatestTrashEntryIndex(entries, path.join(tempRoot, 'elsewhere'), 'file.txt')).toBe(-1);
  });
});
