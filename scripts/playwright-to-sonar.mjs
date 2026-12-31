import fs from 'node:fs';
import path from 'node:path';

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function collectSpecs(suite, titles, target, rootPrefix) {
  const nextTitles = suite.title ? [...titles, suite.title] : titles;
  for (const spec of suite.specs ?? []) {
    const rawFile = (spec.file ?? suite.file ?? 'app.spec.ts').replaceAll('\\', '/');
    const filePath = rootPrefix && !rawFile.startsWith(`${rootPrefix}/`)
      ? `${rootPrefix}/${rawFile}`
      : rawFile;
    const testResults = spec.tests ?? [];
    for (const test of testResults) {
      const result = test.results?.[test.results.length - 1];
      const testName = [...nextTitles, spec.title].filter(Boolean).join(' - ');
      const entry = {
        name: testName,
        duration: result?.duration ?? 0,
        status: result?.status ?? 'unknown',
        error: result?.error?.message ?? '',
      };
      const list = target.get(filePath) ?? [];
      list.push(entry);
      target.set(filePath, list);
    }
  }
  for (const child of suite.suites ?? []) {
    collectSpecs(child, nextTitles, target, rootPrefix);
  }
}

const [inputFile, outputFile] = process.argv.slice(2);
if (!inputFile || !outputFile) {
  console.error('Usage: node scripts/playwright-to-sonar.mjs <playwright-json> <outputXml>');
  process.exit(1);
}

const report = JSON.parse(fs.readFileSync(inputFile, 'utf8'));
const grouped = new Map();
const rootPrefix = report.config?.rootDir
  ? path.relative(process.cwd(), report.config.rootDir).replaceAll('\\', '/')
  : '';
for (const suite of report.suites ?? []) {
  collectSpecs(suite, [], grouped, rootPrefix);
}

const lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<testExecutions version="1">'];
for (const [filePath, tests] of grouped.entries()) {
  lines.push(`  <file path="${escapeXml(filePath)}">`);
  for (const test of tests) {
    const attrs = `name="${escapeXml(test.name)}" duration="${Math.round(test.duration)}"`;
    if (test.status === 'passed') {
      lines.push(`    <testCase ${attrs} />`);
    } else if (test.status === 'failed' || test.status === 'timedOut') {
      const failureMessage = escapeXml(test.error || test.status);
      lines.push(
        `    <testCase ${attrs}>`,
        `      <failure message="${failureMessage}">${failureMessage}</failure>`,
        '    </testCase>',
      );
    } else {
      lines.push(
        `    <testCase ${attrs}>`,
        `      <skipped message="${escapeXml(test.status)}" />`,
        '    </testCase>',
      );
    }
  }
  lines.push('  </file>');
}
lines.push('</testExecutions>', '');

fs.mkdirSync(path.dirname(outputFile), { recursive: true });
fs.writeFileSync(outputFile, lines.join('\n'));
console.log(`Converted Playwright report to Sonar test report: ${outputFile}`);
