import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import v8ToIstanbul from 'v8-to-istanbul';
import coverage from 'istanbul-lib-coverage';
import libReport from 'istanbul-lib-report';
import reports from 'istanbul-reports';

const { createCoverageMap } = coverage;
const { createContext } = libReport;

const [inputDir, outputFile] = process.argv.slice(2);
if (!inputDir || !outputFile) {
  console.error('Usage: node scripts/e2e-coverage-to-lcov.mjs <rawCoverageDir> <outputLcov>');
  process.exit(1);
}

const repoRoot = process.cwd();

function resolveScriptPath(scriptUrl) {
  if (scriptUrl.startsWith('file://')) {
    return fileURLToPath(scriptUrl);
  }
  if (path.isAbsolute(scriptUrl)) {
    return scriptUrl;
  }
  return null;
}

function isAppBundlePath(scriptPath) {
  const relativePath = path.relative(repoRoot, scriptPath).replaceAll('\\', '/');
  return relativePath.startsWith('dist/') || relativePath.startsWith('dist-electron/');
}

function toSourceRelativePath(sourcePath) {
  let resolvedPath = sourcePath;
  if (resolvedPath.startsWith('file://')) {
    resolvedPath = fileURLToPath(resolvedPath);
  }
  if (!path.isAbsolute(resolvedPath)) {
    resolvedPath = path.resolve(repoRoot, resolvedPath);
  }

  const relativePath = path.relative(repoRoot, resolvedPath).replaceAll('\\', '/');
  if (relativePath.startsWith('..') || relativePath.startsWith('/')) {
    return null;
  }
  if (!relativePath.startsWith('src/') && !relativePath.startsWith('electron/')) {
    return null;
  }
  return relativePath;
}

function normalizeCoveragePaths(coverage) {
  const normalized = {};
  for (const [sourcePath, fileCoverage] of Object.entries(coverage)) {
    const relativePath = toSourceRelativePath(sourcePath);
    if (!relativePath) continue;

    const canonicalPath = path.resolve(repoRoot, relativePath);
    normalized[canonicalPath] = {
      ...fileCoverage,
      path: canonicalPath,
    };
  }
  return normalized;
}

if (!fs.existsSync(inputDir)) {
  console.error(`Raw E2E coverage directory not found: ${inputDir}`);
  process.exit(1);
}

const rawFiles = fs.readdirSync(inputDir).filter(fileName => fileName.endsWith('.json'));
if (rawFiles.length === 0) {
  console.error(`No raw E2E coverage files found in ${inputDir}`);
  process.exit(1);
}

const coverageMap = createCoverageMap({});
let convertedScriptCount = 0;

for (const rawFile of rawFiles) {
  const rawCoverage = JSON.parse(fs.readFileSync(path.join(inputDir, rawFile), 'utf8'));
  for (const script of rawCoverage.scripts ?? []) {
    if (!script.url) continue;
    const scriptPath = resolveScriptPath(script.url);
    if (!scriptPath || !isAppBundlePath(scriptPath)) continue;

    const converter = v8ToIstanbul(scriptPath);
    await converter.load();
    converter.applyCoverage(script.functions ?? []);
    const normalized = normalizeCoveragePaths(converter.toIstanbul());
    if (Object.keys(normalized).length === 0) continue;

    coverageMap.merge(normalized);
    convertedScriptCount += 1;
  }
}

if (convertedScriptCount === 0) {
  console.error(`No application scripts were found in E2E coverage under ${inputDir}`);
  process.exit(1);
}

const context = createContext({
  dir: path.dirname(outputFile),
  coverageMap,
});
reports.create('lcovonly', {
  file: path.basename(outputFile),
  projectRoot: repoRoot,
}).execute(context);

console.log(
  `Converted ${convertedScriptCount} E2E coverage script(s) from ${rawFiles.length} file(s) into ${outputFile}`,
);
