import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  addDeleteHistoryEntries,
  findLatestTrashEntryIndex,
  moveFileToAppTrash,
  pruneTrashEntries,
  removeHistoryEntriesForTrash,
  restoreTrashEntry,
  type TrashEntry,
} from './trash';
import { useTestWorkspace } from '../../tests/helpers/test-workspace';

describe('app-managed trash', () => {
  const workspace = useTestWorkspace();

  it('moves a file to app trash and restores its original content', async () => {
    const sourcePath = path.join(workspace.workspaceDir, 'file.txt');
    await fs.promises.writeFile(sourcePath, 'original content');

    const entry = await moveFileToAppTrash(workspace.trashDir, sourcePath, workspace.workspaceDir, 'file.txt');

    expect(await workspace.exists(sourcePath)).toBe(false);
    expect(await fs.promises.readFile(entry.trashPath, 'utf8')).toBe('original content');

    await restoreTrashEntry(entry, sourcePath);

    expect(await fs.promises.readFile(sourcePath, 'utf8')).toBe('original content');
    expect(await workspace.exists(entry.trashPath)).toBe(false);
  });

  it('refuses to overwrite an existing file when restoring', async () => {
    const sourcePath = path.join(workspace.workspaceDir, 'file.txt');
    await fs.promises.writeFile(sourcePath, 'old content');
    const entry = await moveFileToAppTrash(workspace.trashDir, sourcePath, workspace.workspaceDir, 'file.txt');
    await fs.promises.writeFile(sourcePath, 'new content');

    await expect(restoreTrashEntry(entry, sourcePath)).rejects.toThrow('already exists');
    expect(await fs.promises.readFile(sourcePath, 'utf8')).toBe('new content');
    expect(await workspace.exists(entry.trashPath)).toBe(true);
  });

  it('finds the most recent trash entry for a directory and file name', () => {
    const entries: TrashEntry[] = [
      {
        id: '1',
        originalName: 'file.txt',
        originalDirectory: workspace.workspaceDir,
        trashPath: path.join(workspace.trashDir, '1'),
        deletedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: '2',
        originalName: 'other.txt',
        originalDirectory: workspace.workspaceDir,
        trashPath: path.join(workspace.trashDir, '2'),
        deletedAt: '2026-01-02T00:00:00.000Z',
      },
      {
        id: '3',
        originalName: 'file.txt',
        originalDirectory: workspace.workspaceDir,
        trashPath: path.join(workspace.trashDir, '3'),
        deletedAt: '2026-01-03T00:00:00.000Z',
      },
    ];

    expect(findLatestTrashEntryIndex(entries, workspace.workspaceDir, 'file.txt')).toBe(2);
    expect(findLatestTrashEntryIndex(entries, workspace.workspaceDir, 'missing.txt')).toBe(-1);
    expect(findLatestTrashEntryIndex(entries, path.join(workspace.rootDir, 'elsewhere'), 'file.txt')).toBe(-1);
  });

  it('prunes expired entries and orphaned trash files', async () => {
    const sourcePath = await workspace.createFile('expired.txt', 'old content');
    const entry = await moveFileToAppTrash(
      workspace.trashDir,
      sourcePath,
      workspace.workspaceDir,
      'expired.txt',
    );
    const expiredEntry = { ...entry, deletedAt: '2026-01-01T00:00:00.000Z' };
    const orphanPath = path.join(workspace.trashDir, 'orphan-file');
    await fs.promises.writeFile(orphanPath, 'orphan');

    const result = await pruneTrashEntries(
      workspace.trashDir,
      [expiredEntry],
      Date.parse('2026-02-01T00:00:00.000Z'),
      24 * 60 * 60 * 1000,
    );

    expect(result.keptEntries).toEqual([]);
    expect(result.removedEntries).toEqual([expiredEntry]);
    expect(await workspace.exists(expiredEntry.trashPath)).toBe(false);
    expect(await workspace.exists(orphanPath)).toBe(false);
  });

  it('keeps only the newest trash entries up to the limit', async () => {
    const firstSource = await workspace.createFile('first.txt', 'first');
    const secondSource = await workspace.createFile('second.txt', 'second');
    const firstEntry = await moveFileToAppTrash(
      workspace.trashDir,
      firstSource,
      workspace.workspaceDir,
      'first.txt',
    );
    const secondEntry = await moveFileToAppTrash(
      workspace.trashDir,
      secondSource,
      workspace.workspaceDir,
      'second.txt',
    );
    const oldEntry = { ...firstEntry, deletedAt: '2026-01-30T00:00:00.000Z' };
    const newEntry = { ...secondEntry, deletedAt: '2026-01-31T00:00:00.000Z' };

    const result = await pruneTrashEntries(
      workspace.trashDir,
      [oldEntry, newEntry],
      Date.parse('2026-02-01T00:00:00.000Z'),
      30 * 24 * 60 * 60 * 1000,
      1,
    );

    expect(result.keptEntries).toEqual([newEntry]);
    expect(result.removedEntries).toEqual([oldEntry]);
    expect(await workspace.exists(oldEntry.trashPath)).toBe(false);
    expect(await workspace.exists(newEntry.trashPath)).toBe(true);
  });

  it('drops metadata for entries whose trash file is missing', async () => {
    const missingEntry: TrashEntry = {
      id: 'missing-id',
      originalName: 'gone.txt',
      originalDirectory: workspace.workspaceDir,
      trashPath: path.join(workspace.trashDir, 'missing-id'),
      deletedAt: '2026-01-31T00:00:00.000Z',
    };

    const result = await pruneTrashEntries(
      workspace.trashDir,
      [missingEntry],
      Date.parse('2026-02-01T00:00:00.000Z'),
    );

    expect(result.keptEntries).toEqual([]);
    expect(result.removedEntries).toEqual([missingEntry]);
  });

  it('adds and removes delete history entries together with trash entries', () => {
    const entry: TrashEntry = {
      id: 'history-id',
      originalName: 'file.txt',
      originalDirectory: workspace.workspaceDir,
      trashPath: path.join(workspace.trashDir, 'history-id'),
      deletedAt: '2026-01-31T00:00:00.000Z',
    };

    const history = addDeleteHistoryEntries([], [entry]);
    expect(history).toEqual([
      {
        originalName: 'file.txt',
        newName: 'DELETED_2026-01-31T00:00:00.000Z',
        timestamp: '2026-01-31T00:00:00.000Z',
      },
    ]);
    expect(removeHistoryEntriesForTrash(history, [entry])).toEqual([]);
  });
});
