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

function normalizeSourcePath(filePath) {
  return filePath.split('\\').join('/');
}

function parseLcov(content, files) {
  let current = null;
  for (const rawLine of content.split('\n')) {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;

    if (line.startsWith('SF:')) {
      const sourceFile = normalizeSourcePath(line.slice(3));
      const existing = files.get(sourceFile);
      current = existing ?? { da: new Map(), fn: new Map(), fnda: new Map(), brda: new Map() };
      if (!existing) files.set(sourceFile, current);
      continue;
    }
    if (!current) continue;

    if (line.startsWith('DA:')) {
      const [lineNumber, hits] = line.slice(3).split(',');
      const key = Number(lineNumber);
      current.da.set(key, (current.da.get(key) ?? 0) + Number(hits));
    } else if (line.startsWith('FN:')) {
      const commaIndex = line.indexOf(',', 3);
      const lineNumber = Number(line.slice(3, commaIndex));
      const name = line.slice(commaIndex + 1);
      current.fn.set(name, lineNumber);
    } else if (line.startsWith('FNDA:')) {
      const commaIndex = line.indexOf(',', 5);
      const hits = Number(line.slice(5, commaIndex));
      const name = line.slice(commaIndex + 1);
      current.fnda.set(name, (current.fnda.get(name) ?? 0) + hits);
    } else if (line.startsWith('BRDA:')) {
      const parts = line.slice(5).split(',');
      const key = parts.slice(0, 3).join(',');
      const taken = parts[3] === '-' ? 0 : Number(parts[3]);
      current.brda.set(key, (current.brda.get(key) ?? 0) + taken);
    } else if (line === 'end_of_record') {
      current = null;
    }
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
  outputLines.push('TN:');
  outputLines.push(`SF:${sourceFile}`);

  for (const [name, lineNumber] of data.fn.entries()) {
    outputLines.push(`FN:${lineNumber},${name}`);
  }
  outputLines.push(`FNF:${data.fn.size}`);
  const hitFunctions = Array.from(data.fn.keys()).filter(name => (data.fnda.get(name) ?? 0) > 0).length;
  outputLines.push(`FNH:${hitFunctions}`);
  for (const [name, hits] of data.fnda.entries()) {
    outputLines.push(`FNDA:${hits},${name}`);
  }

  for (const [key, taken] of data.brda.entries()) {
    outputLines.push(`BRDA:${key},${taken}`);
  }
  outputLines.push(`BRF:${data.brda.size}`);
  const hitBranches = Array.from(data.brda.values()).filter(taken => taken > 0).length;
  outputLines.push(`BRH:${hitBranches}`);

  for (const [lineNumber, hits] of Array.from(data.da.entries()).sort((a, b) => a[0] - b[0])) {
    outputLines.push(`DA:${lineNumber},${hits}`);
  }
  outputLines.push(`LF:${data.da.size}`);
  const hitLines = Array.from(data.da.values()).filter(hits => hits > 0).length;
  outputLines.push(`LH:${hitLines}`);
  outputLines.push('end_of_record');
}

fs.mkdirSync(path.dirname(outputFile), { recursive: true });
fs.writeFileSync(outputFile, `${outputLines.join('\n')}\n`);
console.log(`Merged ${lcovFiles.length} lcov file(s) into ${outputFile}`);
