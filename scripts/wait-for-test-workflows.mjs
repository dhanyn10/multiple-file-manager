import fs from 'node:fs';

const token = process.env.GITHUB_TOKEN;
const repository = process.env.GITHUB_REPOSITORY;
const targetSha = process.env.TARGET_SHA;

if (!token || !repository || !targetSha) {
  console.error('GITHUB_TOKEN, GITHUB_REPOSITORY, and TARGET_SHA are required');
  process.exit(1);
}

const workflows = [
  { key: 'unit_linux', file: 'unit-tests-linux.yml' },
  { key: 'unit_windows', file: 'unit-tests-windows.yml' },
  { key: 'e2e_linux', file: 'e2e-tests-linux.yml' },
  { key: 'e2e_windows', file: 'e2e-tests-windows.yml' },
];

const headers = {
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'User-Agent': 'mfm-ci',
};

async function getRuns(workflowFile) {
  const url = `https://api.github.com/repos/${repository}/actions/workflows/${encodeURIComponent(workflowFile)}/runs?head_sha=${targetSha}&per_page=20`;
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`GitHub API error ${response.status} for ${workflowFile}`);
  }
  const data = await response.json();
  return data.workflow_runs ?? [];
}

const deadline = Date.now() + 20 * 60 * 1000;

while (Date.now() < deadline) {
  const pending = [];
  const runIds = {};
  let failed = false;

  for (const workflow of workflows) {
    const runs = await getRuns(workflow.file);
    const run = runs.find(item =>
      item.head_sha === targetSha && ['push', 'pull_request', 'workflow_dispatch'].includes(item.event)
    );

    if (!run) {
      pending.push(`${workflow.file} (no run)`);
      continue;
    }
    if (run.status !== 'completed') {
      pending.push(`${workflow.file} (${run.status})`);
      continue;
    }
    if (run.conclusion !== 'success') {
      console.error(`${workflow.file} failed with conclusion: ${run.conclusion}`);
      failed = true;
      continue;
    }
    runIds[workflow.key] = run.id;
  }

  if (failed) {
    process.exit(1);
  }

  if (pending.length === 0) {
    const output = Object.entries(runIds).map(([key, value]) => `${key}=${value}`).join('\n') + '\n';
    if (process.env.GITHUB_OUTPUT) {
      fs.appendFileSync(process.env.GITHUB_OUTPUT, output);
    } else {
      console.log(output);
    }
    console.log('All test workflows completed successfully');
    process.exit(0);
  }

  console.log(`Waiting for: ${pending.join(', ')}`);
  await new Promise(resolve => setTimeout(resolve, 10000));
}

console.error('Timed out waiting for all test workflows to complete');
process.exit(1);
