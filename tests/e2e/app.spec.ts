import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  clearRawCoverage,
  collectMainCoverage,
  collectRendererCoverage,
  createMainCoverageDir,
  e2eCoverageEnabled,
  saveCoverage,
  startRendererCoverage,
} from './coverage';

const require = createRequire(import.meta.url);
const electronPath = require('electron') as string;

interface LaunchedApp {
  app: ElectronApplication;
  page: Page;
}

async function launchApp(workDir: string, userDataDir: string, mainCoverageDir: string): Promise<LaunchedApp> {
  const app = await electron.launch({
    executablePath: electronPath,
    args: [path.resolve('.'), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      MFM_USER_DATA_DIR: userDataDir,
      ...(e2eCoverageEnabled ? { NODE_V8_COVERAGE: mainCoverageDir } : {}),
    },
  });
  const page = await app.firstWindow();
  await startRendererCoverage(page);
  await page.waitForLoadState('domcontentloaded');
  await app.evaluate(({ dialog }, directory) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [directory] })) as typeof dialog.showOpenDialog;
  }, workDir);
  return { app, page };
}

test.describe('Electron app integration flow', () => {
  let app: ElectronApplication;
  let page: Page;
  let tempRoot: string;
  let workDir: string;
  let userDataDir: string;
  let mainCoverageDir: string;

  test.beforeAll(async () => {
    await clearRawCoverage();
  });

  test.beforeEach(async () => {
    tempRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mfm-e2e-'));
    workDir = path.join(tempRoot, 'workspace');
    userDataDir = path.join(tempRoot, 'user-data');
    mainCoverageDir = createMainCoverageDir(tempRoot);
    await fs.promises.mkdir(workDir, { recursive: true });
    if (e2eCoverageEnabled) {
      await fs.promises.mkdir(mainCoverageDir, { recursive: true });
    }
    await fs.promises.writeFile(path.join(workDir, 'report.txt'), 'original');
    await fs.promises.writeFile(path.join(workDir, 'report_copy.txt'), 'duplicate');

    const launched = await launchApp(workDir, userDataDir, mainCoverageDir);
    app = launched.app;
    page = launched.page;
  });

  test.afterEach(async () => {
    const rendererScripts = await collectRendererCoverage(page);
    if (app) {
      await app.close();
    }
    const mainScripts = await collectMainCoverage(mainCoverageDir);
    await saveCoverage([...rendererScripts, ...mainScripts]);
    await fs.promises.rm(tempRoot, { recursive: true, force: true });
  });

  test('deletes a duplicate and restores it from app trash after restart', async () => {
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

    const firstRendererCoverage = await collectRendererCoverage(page);
    await app.close();
    const firstMainCoverage = await collectMainCoverage(mainCoverageDir);
    await saveCoverage([...firstRendererCoverage, ...firstMainCoverage]);

    mainCoverageDir = path.join(tempRoot, 'main-coverage-restart');
    if (e2eCoverageEnabled) {
      await fs.promises.mkdir(mainCoverageDir, { recursive: true });
    }
    const restarted = await launchApp(workDir, userDataDir, mainCoverageDir);
    app = restarted.app;
    page = restarted.page;

    await page.getByRole('button', { name: 'Browse...' }).click();
    await expect(page.getByRole('button', { name: 'report.txt' })).toBeVisible();
    await page.getByRole('button', { name: 'History' }).click();

    const undoRow = page.locator('tr').filter({
      has: page.locator('button[title="Undo rename"]'),
    }).first();
    await expect(undoRow).toContainText('report_copy.txt');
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

  test('inserts text at a position in the file name', async () => {
    await page.getByRole('button', { name: 'Browse...' }).click();
    await expect(page.getByRole('button', { name: 'report.txt' })).toBeVisible();

    await page.getByRole('button', { name: 'report.txt' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: '-- Select Action --' }).click();
    await page.getByRole('button', { name: 'Insert text at position' }).click();
    await page.locator('#insert-index ~ input[type="number"]').fill('6');
    await page.getByLabel('Text to Insert').fill('_v2');
    await page.getByRole('button', { name: 'Execute Rename' }).click();

    await expect(page.getByRole('button', { name: 'report_v2.txt' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'report.txt' })).toHaveCount(0);
    await expect(fs.promises.readFile(path.join(workDir, 'report_v2.txt'), 'utf8')).resolves.toBe('original');
  });

  test('detects missing files in a numeric sequence', async () => {
    await fs.promises.writeFile(path.join(workDir, 'clip_001.txt'), 'one');
    await fs.promises.writeFile(path.join(workDir, 'clip_003.txt'), 'three');

    await page.getByRole('button', { name: 'Browse...' }).click();
    await expect(page.getByRole('button', { name: 'clip_001.txt' })).toBeVisible();

    await page.getByRole('button', { name: 'clip_001.txt' }).click();
    await page.getByRole('button', { name: 'clip_003.txt' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: '-- Select Action --' }).click();
    await page.getByRole('button', { name: 'Detect Missing Files' }).click();

    await expect(page.getByRole('heading', { name: 'Missing Files Report' })).toBeVisible();
    await expect(page.getByText('Missing 1 file(s)')).toBeVisible();
    await expect(page.getByText('Between clip_002.txt and clip_002.txt')).toBeVisible();
  });
});
