import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildDeletePlan, buildRenamePlan, buildRestorePlan } from './operations';
import type { TrashEntry } from './trash';

describe('bulk operation preflight', () => {
  let tempRoot: string;
  let workspaceDir: string;

  beforeEach(async () => {
    tempRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mfm-operations-'));
    workspaceDir = path.join(tempRoot, 'workspace');
    await fs.promises.mkdir(workspaceDir, { recursive: true });
  });

  afterEach(async () => {
    await fs.promises.rm(tempRoot, { recursive: true, force: true });
  });

  async function createFile(name: string, content = 'content'): Promise<string> {
    const filePath = path.join(workspaceDir, name);
    await fs.promises.writeFile(filePath, content);
    return filePath;
  }

  describe('buildRenamePlan', () => {
    it('builds a valid rename plan', async () => {
      await createFile('a.txt');

      const plan = await buildRenamePlan(workspaceDir, [
        { originalName: 'a.txt', newName: 'b.txt' },
      ]);

      expect(plan).toHaveLength(1);
      expect(plan[0].oldPath).toBe(path.join(workspaceDir, 'a.txt'));
      expect(plan[0].newPath).toBe(path.join(workspaceDir, 'b.txt'));
    });

    it('rejects missing source files', async () => {
      await expect(buildRenamePlan(workspaceDir, [
        { originalName: 'missing.txt', newName: 'b.txt' },
      ])).rejects.toThrow('Source file not found');
    });

    it('rejects existing targets', async () => {
      await createFile('a.txt');
      await createFile('b.txt');

      await expect(buildRenamePlan(workspaceDir, [
        { originalName: 'a.txt', newName: 'b.txt' },
      ])).rejects.toThrow('Target file already exists');
    });

    it('rejects duplicate target names in the same batch', async () => {
      await createFile('a.txt');
      await createFile('b.txt');

      await expect(buildRenamePlan(workspaceDir, [
        { originalName: 'a.txt', newName: 'c.txt' },
        { originalName: 'b.txt', newName: 'c.txt' },
      ])).rejects.toThrow('Duplicate target file name');
    });

    it('rejects duplicate source files in the same batch', async () => {
      await createFile('a.txt');

      await expect(buildRenamePlan(workspaceDir, [
        { originalName: 'a.txt', newName: 'b.txt' },
        { originalName: 'a.txt', newName: 'c.txt' },
      ])).rejects.toThrow('Duplicate source file');
    });

    it('allows case-only renames', async () => {
      await createFile('a.txt');

      const plan = await buildRenamePlan(workspaceDir, [
        { originalName: 'a.txt', newName: 'A.txt' },
      ]);

      expect(plan).toHaveLength(1);
    });

    it('rejects path traversal in rename operations', async () => {
      await createFile('a.txt');

      await expect(buildRenamePlan(workspaceDir, [
        { originalName: 'a.txt', newName: '../escape.txt' },
      ])).rejects.toThrow('Invalid file name');
    });
  });

  describe('buildDeletePlan', () => {
    it('builds a valid delete plan', async () => {
      await createFile('a.txt');

      const plan = await buildDeletePlan(workspaceDir, ['a.txt']);

      expect(plan).toEqual([
        { fileName: 'a.txt', fullPath: path.join(workspaceDir, 'a.txt') },
      ]);
    });

    it('rejects missing and duplicate files', async () => {
      await createFile('a.txt');

      await expect(buildDeletePlan(workspaceDir, ['missing.txt'])).rejects.toThrow('File not found');
      await expect(buildDeletePlan(workspaceDir, ['a.txt', 'a.txt'])).rejects.toThrow('Duplicate file name');
    });
  });

  describe('buildRestorePlan', () => {
    it('builds a valid restore plan when trash and target are ready', async () => {
      const trashPath = path.join(tempRoot, 'trashed-file');
      await fs.promises.writeFile(trashPath, 'trashed content');
      const entry: TrashEntry = {
        id: 'trash-1',
        originalName: 'a.txt',
        originalDirectory: workspaceDir,
        trashPath,
        deletedAt: '2026-01-01T00:00:00.000Z',
      };

      const plan = await buildRestorePlan(workspaceDir, ['a.txt'], [entry]);

      expect(plan).toHaveLength(1);
      expect(plan[0].entry).toBe(entry);
      expect(plan[0].targetPath).toBe(path.join(workspaceDir, 'a.txt'));
    });

    it('rejects missing trash entries and existing targets', async () => {
      const entry: TrashEntry = {
        id: 'trash-1',
        originalName: 'a.txt',
        originalDirectory: workspaceDir,
        trashPath: path.join(tempRoot, 'trashed-file'),
        deletedAt: '2026-01-01T00:00:00.000Z',
      };

      await expect(buildRestorePlan(workspaceDir, ['a.txt'], [entry])).rejects.toThrow('Trash file missing');

      await fs.promises.writeFile(entry.trashPath, 'content');
      await createFile('a.txt');
      await expect(buildRestorePlan(workspaceDir, ['a.txt'], [entry])).rejects.toThrow('already exists');

      await expect(buildRestorePlan(workspaceDir, ['b.txt'], [entry])).rejects.toThrow('File not found in trash');
    });
  });
});
