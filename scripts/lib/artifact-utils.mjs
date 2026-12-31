import fs from 'node:fs';
import path from 'node:path';

export function collectFiles(directory, fileName) {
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

export function normalizeSeparators(value) {
  return value.split('\\').join('/');
}
