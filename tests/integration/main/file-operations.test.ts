import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  executeDeleteBulk,
  executeRenameBulk,
  executeRestoreBulk,
} from '../../../electron/main/file-operations';
import type { TrashEntry } from '../../../electron/main/trash';
import type { RenameOperation } from '../../../src/shared/types';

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

  function workspacePath(name: string): string {
    return path.join(workspaceDir, name);
  }

  async function createFile(name: string, content: string): Promise<void> {
    await fs.promises.writeFile(workspacePath(name), content);
  }

  async function expectFileContent(name: string, expectedContent: string): Promise<void> {
    await expect(fs.promises.readFile(workspacePath(name), 'utf8')).resolves.toBe(expectedContent);
  }

  async function expectFileMissing(name: string): Promise<void> {
    await expect(fs.promises.access(workspacePath(name))).rejects.toThrow();
  }

  function renameFiles(operations: RenameOperation[]) {
    return executeRenameBulk(workspaceDir, operations);
  }

  function deleteFiles(fileNames: string[], entries: TrashEntry[] = []) {
    return executeDeleteBulk(workspaceDir, fileNames, trashDir, entries);
  }

  function restoreFiles(fileNames: string[], entries: TrashEntry[]) {
    return executeRestoreBulk(workspaceDir, fileNames, entries);
  }

  it('renames files and reports completed operations for history', async () => {
    await createFile('alpha.txt', 'alpha content');

    const { result, completedOperations } = await renameFiles([
      { originalName: 'alpha.txt', newName: 'beta.txt' },
    ]);

    expect(result.success).toBe(true);
    expect(result.results).toEqual([
      { item: 'alpha.txt', target: 'beta.txt', success: true },
    ]);
    expect(completedOperations).toHaveLength(1);
    expect(completedOperations[0]).toMatchObject({
      originalName: 'alpha.txt',
      newName: 'beta.txt',
      timestamp: expect.any(String),
    });
    await expectFileContent('beta.txt', 'alpha content');
    await expectFileMissing('alpha.txt');
  });

  it('moves deleted files to app trash and restores their original content', async () => {
    await createFile('report.txt', 'important report');

    const deleteResult = await deleteFiles(['report.txt']);
    expect(deleteResult.result.success).toBe(true);
    expect(deleteResult.trashEntries).toHaveLength(1);
    await expectFileMissing('report.txt');

    const restoreResult = await restoreFiles(['report.txt'], deleteResult.trashEntries);
    expect(restoreResult.result.success).toBe(true);
    expect(restoreResult.trashEntries).toHaveLength(0);
    await expectFileContent('report.txt', 'important report');
  });

  it('fails preflight without modifying files when a rename target exists', async () => {
    await createFile('alpha.txt', 'alpha');
    await createFile('beta.txt', 'beta');

    const { result, completedOperations } = await renameFiles([
      { originalName: 'alpha.txt', newName: 'beta.txt' },
    ]);

    expect(result.success).toBe(false);
    expect(result.error).toContain('Target file already exists');
    expect(completedOperations).toEqual([]);
    await expectFileContent('alpha.txt', 'alpha');
    await expectFileContent('beta.txt', 'beta');
  });

  it('does not overwrite an existing target on restore and keeps the trash entry', async () => {
    await createFile('notes.txt', 'old');
    const deleteResult = await deleteFiles(['notes.txt']);
    await createFile('notes.txt', 'new');

    const restoreResult = await restoreFiles(['notes.txt'], deleteResult.trashEntries);

    expect(restoreResult.result.success).toBe(false);
    expect(restoreResult.result.error).toContain('already exists');
    expect(restoreResult.trashEntries).toHaveLength(1);
    await expectFileContent('notes.txt', 'new');
  });
});
