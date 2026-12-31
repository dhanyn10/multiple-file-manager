import { describe, expect, it } from 'vitest';
import {
  executeDeleteBulk,
  executeRenameBulk,
  executeRestoreBulk,
} from '../../../electron/main/file-operations';
import type { TrashEntry } from '../../../electron/main/trash';
import type { RenameOperation } from '../../../src/shared/types';
import { useTestWorkspace } from '../../helpers/test-workspace';

describe('main process file operations integration', () => {
  const workspace = useTestWorkspace();

  function renameFiles(operations: RenameOperation[]) {
    return executeRenameBulk(workspace.workspaceDir, operations);
  }

  function deleteFiles(fileNames: string[], entries: TrashEntry[] = []) {
    return executeDeleteBulk(workspace.workspaceDir, fileNames, workspace.trashDir, entries);
  }

  function restoreFiles(fileNames: string[], entries: TrashEntry[]) {
    return executeRestoreBulk(workspace.workspaceDir, fileNames, entries);
  }

  it('renames files and reports completed operations for history', async () => {
    await workspace.createFile('alpha.txt', 'alpha content');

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
    await workspace.expectFileContent('beta.txt', 'alpha content');
    await workspace.expectFileMissing('alpha.txt');
  });

  it('moves deleted files to app trash and restores their original content', async () => {
    await workspace.createFile('report.txt', 'important report');

    const deleteResult = await deleteFiles(['report.txt']);
    expect(deleteResult.result.success).toBe(true);
    expect(deleteResult.trashEntries).toHaveLength(1);
    await workspace.expectFileMissing('report.txt');

    const restoreResult = await restoreFiles(['report.txt'], deleteResult.trashEntries);
    expect(restoreResult.result.success).toBe(true);
    expect(restoreResult.trashEntries).toHaveLength(0);
    await workspace.expectFileContent('report.txt', 'important report');
  });

  it('fails preflight without modifying files when a rename target exists', async () => {
    await workspace.createFile('alpha.txt', 'alpha');
    await workspace.createFile('beta.txt', 'beta');

    const { result, completedOperations } = await renameFiles([
      { originalName: 'alpha.txt', newName: 'beta.txt' },
    ]);

    expect(result.success).toBe(false);
    expect(result.error).toContain('Target file already exists');
    expect(completedOperations).toEqual([]);
    await workspace.expectFileContent('alpha.txt', 'alpha');
    await workspace.expectFileContent('beta.txt', 'beta');
  });

  it('does not overwrite an existing target on restore and keeps the trash entry', async () => {
    await workspace.createFile('notes.txt', 'old');
    const deleteResult = await deleteFiles(['notes.txt']);
    await workspace.createFile('notes.txt', 'new');

    const restoreResult = await restoreFiles(['notes.txt'], deleteResult.trashEntries);

    expect(restoreResult.result.success).toBe(false);
    expect(restoreResult.result.error).toContain('already exists');
    expect(restoreResult.trashEntries).toHaveLength(1);
    await workspace.expectFileContent('notes.txt', 'new');
  });
});
