import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

/*
  The ops workflows (PROJ-242): what a later edit must not quietly undo.
  docs/decisions/tracing.md.
*/

const read = (name: string) => readFileSync(join(import.meta.dirname, '..', '.github', 'workflows', name), 'utf8');
const FILES = ['ops-site.yml', 'ops-summary.yml'] as const;

describe.each(FILES)('%s', (name) => {
  const text = read(name);

  test('runs off the hour, in UTC', () => {
    expect(text).toMatch(/- cron: '[1-9]\d? [^']+'/);
    // A `timezone:` key never fired, 18 December 2026 (tracing.md).
    expect(text).not.toMatch(/^\s+timezone:/m);
  });

  test('every action is pinned to a commit', () => {
    const uses = [...text.matchAll(/uses: (\S+)/g)].map((match) => match[1] ?? '');
    expect(uses.length).toBeGreaterThan(0);
    for (const use of uses) expect(use).toMatch(/@[0-9a-f]{40}$/);
  });

  test('installs without scripts and keeps no token in the checkout', () => {
    expect(text).toContain('npm ci --ignore-scripts');
    expect(text).toContain('persist-credentials: false');
  });

  test('no expression is pasted into a command line', () => {
    const runs = text.split('\n').filter((line) => /^\s+(?:- )?run: /.test(line));
    expect(runs.length).toBeGreaterThan(0);
    for (const line of runs) expect(line).not.toContain('${{');
  });
});

test('only the summary may mint a Google credential, and as ops-reader', () => {
  expect(read('ops-site.yml')).not.toContain('id-token');
  expect(read('ops-site.yml')).not.toContain('google-github-actions');
  expect(read('ops-summary.yml')).toContain('service_account: ${{ vars.GCP_OPS_SERVICE_ACCOUNT }}');
});
