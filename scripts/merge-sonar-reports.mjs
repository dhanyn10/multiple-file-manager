import fs from 'node:fs';
import path from 'node:path';

function collectFiles(directory, fileName) {
  const results = [];
  if (!fs.existsSync(directory)) return results;

  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(fullPath, fileName));
    } else if (entry.name === fileName) {
      results.push(fullPath);
    }
  }
  return results;
}

function normalizeFilePath(value) {
  return value.split('\\').join('/');
}

const [inputDir, outputFile] = process.argv.slice(2);
if (!inputDir || !outputFile) {
  console.error('Usage: node scripts/merge-sonar-reports.mjs <inputDir> <outputFile>');
  process.exit(1);
}

const reportFiles = collectFiles(inputDir, 'sonar-report.xml');
if (reportFiles.length === 0) {
  console.error(`No sonar-report.xml files found under ${inputDir}`);
  process.exit(1);
}

const fileBlocks = new Map();
for (const reportFile of reportFiles) {
  const content = fs.readFileSync(reportFile, 'utf8');
  let cursor = 0;
  while (cursor < content.length) {
    const start = content.indexOf('<file ', cursor);
    if (start === -1) break;
    const end = content.indexOf('</file>', start);
    if (end === -1) break;

    const block = content.slice(start, end + '</file>'.length);
    const pathStart = block.indexOf('path="') + 'path="'.length;
    const pathEnd = block.indexOf('"', pathStart);
    if (pathStart > 0 && pathEnd > pathStart) {
      const sourcePath = normalizeFilePath(block.slice(pathStart, pathEnd));
      const normalizedBlock = block.slice(0, pathStart) + sourcePath + block.slice(pathEnd);
      if (!fileBlocks.has(sourcePath)) {
        fileBlocks.set(sourcePath, normalizedBlock);
      }
    }
    cursor = end + '</file>'.length;
  }
}

const merged = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<testExecutions version="1">',
  ...Array.from(fileBlocks.values()),
  '</testExecutions>',
  '',
].join('\n');

fs.mkdirSync(path.dirname(outputFile), { recursive: true });
fs.writeFileSync(outputFile, merged);
console.log(`Merged ${reportFiles.length} Sonar report(s) into ${outputFile}`);
