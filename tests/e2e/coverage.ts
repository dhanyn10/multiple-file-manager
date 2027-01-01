import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';

export interface CoverageRange {
  startOffset: number;
  endOffset: number;
  count: number;
}

export interface CoverageFunction {
  functionName: string;
  ranges: CoverageRange[];
  isBlockCoverage: boolean;
}

export interface ScriptCoverage {
  url: string;
  functions: CoverageFunction[];
}

export const e2eCoverageEnabled = process.env.MFM_E2E_COVERAGE === '1';

const rawCoverageDir = path.resolve('coverage-e2e/raw');

export function createMainCoverageDir(tempRoot: string): string {
  return path.join(tempRoot, 'main-coverage');
}

export async function clearRawCoverage(): Promise<void> {
  if (!e2eCoverageEnabled) return;
  await fs.promises.rm(rawCoverageDir, { recursive: true, force: true });
}

export async function startRendererCoverage(page: Page): Promise<void> {
  if (!e2eCoverageEnabled) return;
  await page.coverage.startJSCoverage({ resetOnNavigation: false });
}

export async function collectRendererCoverage(page: Page): Promise<ScriptCoverage[]> {
  if (!e2eCoverageEnabled) return [];

  try {
    const entries = await page.coverage.stopJSCoverage();
    return entries.map(entry => ({
      url: entry.url,
      functions: entry.functions,
    }));
  } catch (error) {
    console.error('Failed to collect renderer E2E coverage:', error);
    return [];
  }
}

function isAppBundleScript(url: string): boolean {
  const normalizedUrl = url.replaceAll('\\', '/');
  return normalizedUrl.includes('/dist/assets/')
    || normalizedUrl.endsWith('/dist-electron/main.js')
    || normalizedUrl.endsWith('/dist-electron/preload.mjs');
}

export async function collectMainCoverage(mainCoverageDir: string): Promise<ScriptCoverage[]> {
  if (!e2eCoverageEnabled) return [];

  const scripts: ScriptCoverage[] = [];
  try {
    const coverageFiles = await fs.promises.readdir(mainCoverageDir);
    for (const coverageFile of coverageFiles) {
      if (!coverageFile.endsWith('.json')) continue;
      const rawCoverage = JSON.parse(
        await fs.promises.readFile(path.join(mainCoverageDir, coverageFile), 'utf8'),
      ) as { result?: Array<{ url?: string; functions?: CoverageFunction[] }> };

      for (const entry of rawCoverage.result ?? []) {
        if (!entry.url || !isAppBundleScript(entry.url)) continue;
        scripts.push({ url: entry.url, functions: entry.functions ?? [] });
      }
    }
  } catch (error) {
    console.error('Failed to collect main-process E2E coverage:', error);
  }

  return scripts;
}

export async function saveCoverage(scripts: ScriptCoverage[]): Promise<void> {
  if (!e2eCoverageEnabled || scripts.length === 0) return;

  await fs.promises.mkdir(rawCoverageDir, { recursive: true });
  const outputFile = path.join(rawCoverageDir, `coverage-${randomUUID()}.json`);
  await fs.promises.writeFile(outputFile, JSON.stringify({ scripts }));
}
