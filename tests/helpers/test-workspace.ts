import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect } from 'vitest';

export function useTestWorkspace() {
  let rootDir = '';
  let workspaceDir = '';
  let trashDir = '';

  beforeEach(async () => {
    rootDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mfm-test-'));
    workspaceDir = path.join(rootDir, 'workspace');
    trashDir = path.join(rootDir, 'trash');
    await fs.promises.mkdir(workspaceDir, { recursive: true });
  });

  afterEach(async () => {
    await fs.promises.rm(rootDir, { recursive: true, force: true });
  });

  function workspacePath(name: string): string {
    return path.join(workspaceDir, name);
  }

  return {
    get rootDir() {
      return rootDir;
    },
    get workspaceDir() {
      return workspaceDir;
    },
    get trashDir() {
      return trashDir;
    },
    workspacePath,
    async createFile(name: string, content = 'content'): Promise<string> {
      const filePath = workspacePath(name);
      await fs.promises.writeFile(filePath, content);
      return filePath;
    },
    async exists(targetPath: string): Promise<boolean> {
      try {
        await fs.promises.access(targetPath);
        return true;
      } catch {
        return false;
      }
    },
    async expectFileContent(name: string, expectedContent: string): Promise<void> {
      await expect(fs.promises.readFile(workspacePath(name), 'utf8')).resolves.toBe(expectedContent);
    },
    async expectFileMissing(name: string): Promise<void> {
      await expect(fs.promises.access(workspacePath(name))).rejects.toThrow();
    },
  };
}
