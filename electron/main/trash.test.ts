import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  findLatestTrashEntryIndex,
  moveFileToAppTrash,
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
});
