import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const electronPath = require('electron') as string;

test.describe('Electron app integration flow', () => {
  let app: ElectronApplication;
  let page: Page;
  let tempRoot: string;
  let workDir: string;
  let userDataDir: string;

  test.beforeEach(async () => {
    tempRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mfm-e2e-'));
    workDir = path.join(tempRoot, 'workspace');
    userDataDir = path.join(tempRoot, 'user-data');
    await fs.promises.mkdir(workDir, { recursive: true });
    await fs.promises.writeFile(path.join(workDir, 'report.txt'), 'original');
    await fs.promises.writeFile(path.join(workDir, 'report_copy.txt'), 'duplicate');

    app = await electron.launch({
      executablePath: electronPath,
      args: [path.resolve('.'), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
      env: {
        ...process.env,
        MFM_USER_DATA_DIR: userDataDir,
      },
    });
    page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await app.evaluate(({ dialog }, directory) => {
      dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [directory] })) as typeof dialog.showOpenDialog;
    }, workDir);
  });

  test.afterEach(async () => {
    await app.close();
    await fs.promises.rm(tempRoot, { recursive: true, force: true });
  });

  test('deletes a duplicate and restores it from app trash', async () => {
    await page.getByRole('button', { name: 'Browse...' }).click();
    await expect(page.getByRole('button', { name: 'report.txt' })).toBeVisible();

    await page.getByRole('button', { name: 'report.txt' }).click();
    await page.getByRole('button', { name: 'report_copy.txt' }).click();
    await page.getByRole('button', { name: 'Next' }).click();

    await page.getByRole('button', { name: '-- Select Action --' }).click();
    await page.getByRole('button', { name: 'Delete Duplicates' }).click();
    await page.getByRole('button', { name: 'Delete Duplicates' }).last().click();

    await expect(page.getByRole('button', { name: 'report_copy.txt' })).toHaveCount(0);
    await expect(fs.promises.access(path.join(workDir, 'report_copy.txt'))).rejects.toThrow();

    const undoRow = page.locator('tr').filter({
      has: page.locator('button[title="Undo rename"]'),
    }).first();
    await undoRow.locator('button[title="Undo rename"]').evaluate((element) => {
      (element as HTMLButtonElement).click();
    });

    await expect(page.getByRole('button', { name: 'report_copy.txt' })).toBeVisible();
    await expect(fs.promises.readFile(path.join(workDir, 'report_copy.txt'), 'utf8')).resolves.toBe('duplicate');
  });

  test('renames a file through the action sidebar', async () => {
    await page.getByRole('button', { name: 'Browse...' }).click();
    await expect(page.getByRole('button', { name: 'report.txt' })).toBeVisible();

    await page.getByRole('button', { name: 'report.txt' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: '-- Select Action --' }).click();
    await page.getByRole('button', { name: 'Rename by name' }).click();
    await page.getByLabel('From', { exact: true }).fill('report');
    await page.getByLabel('To', { exact: true }).fill('summary');
    await page.getByRole('button', { name: 'Execute Rename' }).click();

    await expect(page.getByRole('button', { name: 'summary.txt' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'report.txt' })).toHaveCount(0);
    await expect(fs.promises.readFile(path.join(workDir, 'summary.txt'), 'utf8')).resolves.toBe('original');
  });
});
