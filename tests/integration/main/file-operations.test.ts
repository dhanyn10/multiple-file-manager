import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  executeDeleteBulk,
  executeRenameBulk,
  executeRestoreBulk,
} from '../../../electron/main/file-operations';

describe('main process file operations integration', () => {
  let tempRoot: string;
  let workspaceDir: string;
  let trashDir: string;

  beforeEach(async () => {
    tempRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mfm-integration-'));
    workspaceDir = path.join(tempRoot, 'workspace');
    trashDir = path.join(tempRoot, 'trash');
    await fs.promises.mkdir(workspaceDir, { recursive: true });
  });

  afterEach(async () => {
    await fs.promises.rm(tempRoot, { recursive: true, force: true });
  });

  async function createFile(name: string, content: string): Promise<string> {
    const filePath = path.join(workspaceDir, name);
    await fs.promises.writeFile(filePath, content);
    return filePath;
  }

  it('renames files and reports completed operations for history', async () => {
    await createFile('alpha.txt', 'alpha content');

    const { result, completedOperations } = await executeRenameBulk(workspaceDir, [
      { originalName: 'alpha.txt', newName: 'beta.txt' },
    ]);

    expect(result.success).toBe(true);
    expect(result.results).toEqual([
      { item: 'alpha.txt', target: 'beta.txt', success: true },
    ]);
    expect(completedOperations).toHaveLength(1);
    expect(completedOperations[0].originalName).toBe('alpha.txt');
    expect(completedOperations[0].newName).toBe('beta.txt');
    expect(completedOperations[0].timestamp).toEqual(expect.any(String));
    await expect(fs.promises.readFile(path.join(workspaceDir, 'beta.txt'), 'utf8')).resolves.toBe('alpha content');
    await expect(fs.promises.access(path.join(workspaceDir, 'alpha.txt'))).rejects.toThrow();
  });

  it('moves deleted files to app trash and restores their original content', async () => {
    await createFile('report.txt', 'important report');

    const deleteResult = await executeDeleteBulk(workspaceDir, ['report.txt'], trashDir, []);
    expect(deleteResult.result.success).toBe(true);
    expect(deleteResult.trashEntries).toHaveLength(1);
    await expect(fs.promises.access(path.join(workspaceDir, 'report.txt'))).rejects.toThrow();

    const restoreResult = await executeRestoreBulk(
      workspaceDir,
      ['report.txt'],
      deleteResult.trashEntries,
    );
    expect(restoreResult.result.success).toBe(true);
    expect(restoreResult.trashEntries).toHaveLength(0);
    await expect(fs.promises.readFile(path.join(workspaceDir, 'report.txt'), 'utf8')).resolves.toBe('important report');
  });

  it('fails preflight without modifying files when a rename target exists', async () => {
    await createFile('alpha.txt', 'alpha');
    await createFile('beta.txt', 'beta');

    const { result, completedOperations } = await executeRenameBulk(workspaceDir, [
      { originalName: 'alpha.txt', newName: 'beta.txt' },
    ]);

    expect(result.success).toBe(false);
    expect(result.error).toContain('Target file already exists');
    expect(completedOperations).toEqual([]);
    await expect(fs.promises.readFile(path.join(workspaceDir, 'alpha.txt'), 'utf8')).resolves.toBe('alpha');
    await expect(fs.promises.readFile(path.join(workspaceDir, 'beta.txt'), 'utf8')).resolves.toBe('beta');
  });

  it('does not overwrite an existing target on restore and keeps the trash entry', async () => {
    await createFile('notes.txt', 'old');
    const deleteResult = await executeDeleteBulk(workspaceDir, ['notes.txt'], trashDir, []);
    await createFile('notes.txt', 'new');

    const restoreResult = await executeRestoreBulk(workspaceDir, ['notes.txt'], deleteResult.trashEntries);

    expect(restoreResult.result.success).toBe(false);
    expect(restoreResult.result.error).toContain('already exists');
    expect(restoreResult.trashEntries).toHaveLength(1);
    await expect(fs.promises.readFile(path.join(workspaceDir, 'notes.txt'), 'utf8')).resolves.toBe('new');
  });
});
