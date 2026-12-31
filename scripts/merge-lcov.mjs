import fs from 'node:fs';
import path from 'node:path';
import { collectFiles, normalizeSeparators } from './lib/artifact-utils.mjs';

function getOrCreateCoverage(files, sourceFile) {
  const existing = files.get(sourceFile);
  if (existing) return existing;

  const coverage = {
    da: new Map(),
    fn: new Map(),
    fnda: new Map(),
    brda: new Map(),
  };
  files.set(sourceFile, coverage);
  return coverage;
}

function applyDa(current, line) {
  const [lineNumber, hits] = line.slice(3).split(',');
  const key = Number(lineNumber);
  current.da.set(key, (current.da.get(key) ?? 0) + Number(hits));
}

function applyFn(current, line) {
  const commaIndex = line.indexOf(',', 3);
  const lineNumber = Number(line.slice(3, commaIndex));
  const name = line.slice(commaIndex + 1);
  current.fn.set(name, lineNumber);
}

function applyFnda(current, line) {
  const commaIndex = line.indexOf(',', 5);
  const hits = Number(line.slice(5, commaIndex));
  const name = line.slice(commaIndex + 1);
  current.fnda.set(name, (current.fnda.get(name) ?? 0) + hits);
}

function applyBrda(current, line) {
  const parts = line.slice(5).split(',');
  const key = parts.slice(0, 3).join(',');
  const taken = parts[3] === '-' ? 0 : Number(parts[3]);
  current.brda.set(key, (current.brda.get(key) ?? 0) + taken);
}

function applyCoverageLine(current, line) {
  if (line.startsWith('DA:')) {
    applyDa(current, line);
  } else if (line.startsWith('FN:')) {
    applyFn(current, line);
  } else if (line.startsWith('FNDA:')) {
    applyFnda(current, line);
  } else if (line.startsWith('BRDA:')) {
    applyBrda(current, line);
  }
}

function parseLcov(content, files) {
  let current = null;

  for (const rawLine of content.split('\n')) {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;

    if (line.startsWith('SF:')) {
      current = getOrCreateCoverage(files, normalizeSeparators(line.slice(3)));
      continue;
    }
    if (!current) continue;
    if (line === 'end_of_record') {
      current = null;
      continue;
    }
    applyCoverageLine(current, line);
  }
}

const [inputDir, outputFile] = process.argv.slice(2);
if (!inputDir || !outputFile) {
  console.error('Usage: node scripts/merge-lcov.mjs <inputDir> <outputFile>');
  process.exit(1);
}

const lcovFiles = collectFiles(inputDir, 'lcov.info');
if (lcovFiles.length === 0) {
  console.error(`No lcov.info files found under ${inputDir}`);
  process.exit(1);
}

const mergedFiles = new Map();
for (const lcovFile of lcovFiles) {
  parseLcov(fs.readFileSync(lcovFile, 'utf8'), mergedFiles);
}

const outputLines = [];
for (const [sourceFile, data] of mergedFiles.entries()) {
  outputLines.push('TN:', `SF:${sourceFile}`);

  for (const [name, lineNumber] of data.fn.entries()) {
    outputLines.push(`FN:${lineNumber},${name}`);
  }
  const hitFunctions = Array.from(data.fn.keys()).filter(name => (data.fnda.get(name) ?? 0) > 0).length;
  outputLines.push(`FNF:${data.fn.size}`, `FNH:${hitFunctions}`);
  for (const [name, hits] of data.fnda.entries()) {
    outputLines.push(`FNDA:${hits},${name}`);
  }

  for (const [key, taken] of data.brda.entries()) {
    outputLines.push(`BRDA:${key},${taken}`);
  }
  const hitBranches = Array.from(data.brda.values()).filter(taken => taken > 0).length;
  outputLines.push(`BRF:${data.brda.size}`, `BRH:${hitBranches}`);

  for (const [lineNumber, hits] of Array.from(data.da.entries()).sort((a, b) => a[0] - b[0])) {
    outputLines.push(`DA:${lineNumber},${hits}`);
  }
  const hitLines = Array.from(data.da.values()).filter(hits => hits > 0).length;
  outputLines.push(`LF:${data.da.size}`, `LH:${hitLines}`, 'end_of_record');
}

fs.mkdirSync(path.dirname(outputFile), { recursive: true });
fs.writeFileSync(outputFile, `${outputLines.join('\n')}\n`);
console.log(`Merged ${lcovFiles.length} lcov file(s) into ${outputFile}`);
