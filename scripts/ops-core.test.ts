import { describe, expect, test } from 'vitest';
import type { ErrorRow, ReportRow } from './error-report';
import type { FreshnessRow } from './freshness-core';
import {
  DEPLOY_GRACE_MS,
  WEEK_MS,
  ago,
  assetsIn,
  errorKind,
  judgeSite,
  publicText,
  shortRunway,
  summarise,
  weekKinds,
  type Built,
} from './ops-core';

/*
  The ops job (PROJ-242, D26), approved by Greg on 17 December 2026:
  docs/decisions/tracing.md, criteria A2–A4 and C1.
*/

const SITE = 'https://gregjrothwell.github.io/quiz/';
const NOW = Date.UTC(2026, 11, 21, 8, 3);
const MINUTE = 60_000;
const DAY = 86_400_000;

// The live page's head on 17 December 2026, as served.
const LIVE = `<!doctype html><html><head>
    <link rel="icon" href="/quiz/favicon.svg">
    <link rel="manifest" href="/quiz/manifest.webmanifest">
    <script type="module" crossorigin src="/quiz/assets/index-C9990Bas.js"></script>
    <link rel="modulepreload" crossorigin href="/quiz/assets/rolldown-runtime-Dd404Og2.js">
    <link rel="modulepreload" crossorigin href="/quiz/assets/motion-RV8chr70.js">
    <link rel="modulepreload" crossorigin href="/quiz/assets/firebase-BgF_lCNY.js">
    <link rel="stylesheet" crossorigin href="/quiz/assets/index-B6hEnzYO.css">
  </head><body><div id="root"></div></body></html>`;

const NAMED = [
  'https://gregjrothwell.github.io/quiz/assets/index-C9990Bas.js',
  'https://gregjrothwell.github.io/quiz/assets/rolldown-runtime-Dd404Og2.js',
  'https://gregjrothwell.github.io/quiz/assets/motion-RV8chr70.js',
  'https://gregjrothwell.github.io/quiz/assets/firebase-BgF_lCNY.js',
  'https://gregjrothwell.github.io/quiz/assets/index-B6hEnzYO.css',
];

const loaded = (urls = NAMED) => urls.map((url) => ({ url, status: 200, bytes: 1000 }));
const page = (html = LIVE, status = 200) => ({ url: SITE, status, bytes: html.length, html });
const built = (html = LIVE, minutesAgo = 120): Built => ({ commit: 'f67fa80d983bdcbc', at: NOW - minutesAgo * MINUTE, html });

describe('assetsIn', () => {
  test('names every script and stylesheet, absolute, once, and not the icon or manifest', () => {
    expect(assetsIn(LIVE, SITE)).toEqual(NAMED);
    expect(assetsIn(`${LIVE}<script src="/quiz/assets/index-C9990Bas.js"></script>`, SITE)).toEqual(NAMED);
  });

  test('reads single-quoted and unquoted attributes, and resolves relative ones against the page', () => {
    const html = `<script src='a.js'></script><link rel=stylesheet href=b.css><link rel="preload" href="c.woff2">`;
    expect(assetsIn(html, SITE)).toEqual([`${SITE}a.js`, `${SITE}b.css`]);
  });

  test('an inline script names nothing', () => {
    expect(assetsIn('<script>window.x = 1</script>', SITE)).toEqual([]);
  });
});

describe('judgeSite (A2)', () => {
  test('green: the page and all five load, and it is the build gh-pages holds', () => {
    const verdict = judgeSite({ index: page(), assets: loaded(), built: built(), now: NOW });
    expect(verdict.ok).toBe(true);
    expect(verdict.lines.join('\n')).toContain('Live build `index-C9990Bas`');
    expect(verdict.lines.join('\n')).toContain('`f67fa80`');
  });

  test('red: an address that does not exist', () => {
    const verdict = judgeSite({ index: page('<h1>404</h1>', 404), assets: [], built: built(), now: NOW });
    expect(verdict.ok).toBe(false);
    expect(verdict.lines[0]).toContain('HTTP 404');
  });

  test('red: no answer at all', () => {
    const verdict = judgeSite({ index: { url: SITE, status: 0, bytes: 0, html: '' }, assets: [], built: built(), now: NOW });
    expect(verdict.ok).toBe(false);
    expect(verdict.lines[0]).toContain('answered nothing');
  });

  test('red: one script missing, though the page loads', () => {
    const assets = loaded().map((asset, index) => (index === 3 ? { ...asset, status: 404, bytes: 9 } : asset));
    const verdict = judgeSite({ index: page(), assets, built: built(), now: NOW });
    expect(verdict.ok).toBe(false);
    expect(verdict.lines.join('\n')).toContain('firebase-BgF_lCNY.js answered HTTP 404');
  });

  test('red: an empty stylesheet, and one the check never fetched', () => {
    const assets = loaded(NAMED.slice(0, 4)).map((asset, index) => (index === 0 ? { ...asset, bytes: 0 } : asset));
    const verdict = judgeSite({ index: page(), assets, built: built(), now: NOW });
    expect(verdict.ok).toBe(false);
    expect(verdict.lines.join('\n')).toContain('empty');
    expect(verdict.lines.join('\n')).toContain('not fetched');
  });

  test('red: a page that names nothing to run', () => {
    const html = '<html><body>Site not found</body></html>';
    const verdict = judgeSite({ index: page(html), assets: [], built: built(html), now: NOW });
    expect(verdict.ok).toBe(false);
  });

  test('a deploy in flight is not an alarm; a hung one is', () => {
    const newer = LIVE.replace('index-C9990Bas', 'index-NEWBUILD');
    const inFlight = judgeSite({ index: page(), assets: loaded(), built: built(newer, 10), now: NOW });
    expect(inFlight.ok).toBe(true);
    expect(inFlight.lines.join('\n')).toContain('Deploying');
    const hung = judgeSite({ index: page(), assets: loaded(), built: built(newer, DEPLOY_GRACE_MS / MINUTE), now: NOW });
    expect(hung.ok).toBe(false);
    expect(hung.lines[0]).toContain('not the one master last built');
  });

  test('red: gh-pages could not be read, so the build is unknown', () => {
    expect(judgeSite({ index: page(), assets: loaded(), built: null, now: NOW }).ok).toBe(false);
  });
});

test('ago reads plainly at every scale', () => {
  expect(ago(1 * MINUTE)).toBe('1 minute');
  expect(ago(30 * MINUTE)).toBe('30 minutes');
  expect(ago(5 * 60 * MINUTE)).toBe('5 hours');
  expect(ago(2852 * MINUTE)).toBe('2 days');
});

describe('errorKind and publicText', () => {
  test('a stale chunk is one kind whichever deploy it names', () => {
    const one = errorKind('Failed to fetch dynamically imported module: https://gregjrothwell.github.io/quiz/assets/Lobby-AbC123.js');
    const two = errorKind('Failed to fetch dynamically imported module: https://gregjrothwell.github.io/quiz/assets/Lobby-Zz9.js');
    expect(one).toBe(two);
    expect(one).not.toContain('github');
  });

  test('numbers and bare domains come out; the app’s words stay', () => {
    expect(errorKind('Answers stopped reaching this device (Missing or insufficient permissions)'))
      .toBe('Answers stopped reaching this device (Missing or insufficient permissions)');
    expect(errorKind('Room 4 of 12 failed, see evil.example.com/x')).toBe('Room # of # failed, see <address>');
  });

  test('the public form is one code span, no backticks or line breaks inside, cut short', () => {
    expect(publicText('a `b`\nc')).toBe('`a b c`');
    const long = publicText('x'.repeat(300));
    expect(long.length).toBeLessThanOrEqual(122);
    expect(long.endsWith('…`')).toBe(true);
  });
});

const row = (message: string, daysAgo: number, extra: Partial<ErrorRow> = {}): ErrorRow => ({
  message,
  source: 'notice',
  room: 'B498QX',
  phase: 'finished',
  build: 'index-C9990Bas',
  device: 'windows',
  at: NOW - daysAgo * DAY,
  ...extra,
});

describe('weekKinds (A3, C1)', () => {
  test('new is a kind not seen before the week; seen-before is not new', () => {
    const { kinds } = weekKinds(
      [
        row('Answers stopped reaching this device (Missing or insufficient permissions)', 30),
        row('Answers stopped reaching this device (Missing or insufficient permissions)', 2),
        row('Answers stopped reaching this device (Missing or insufficient permissions)', 1, { room: 'K2M7PA', build: 'index-NEW' }),
        row('Something new went wrong', 1, { source: 'error', phase: null }),
      ],
      NOW - WEEK_MS,
    );
    expect(kinds).toEqual([
      expect.objectContaining({ count: 2, rooms: 2, builds: 2, isNew: false }),
      expect.objectContaining({ kind: 'Something new went wrong', count: 1, isNew: true, sources: ['error'], phases: [] }),
    ]);
  });

  test('check-rules’ probe rows are left out and counted for the week only', () => {
    const { kinds, probes } = weekKinds([row('rules-check probe', 1), row('rules-check probe', 20)], NOW - WEEK_MS);
    expect(kinds).toEqual([]);
    expect(probes).toBe(1);
  });
});

const fresh = (title: string, weeksLeft: number | null): FreshnessRow => ({
  pack: title.toLowerCase(),
  title,
  size: 100,
  asked: 80,
  unseen: 20,
  roundLength: 15,
  freshRounds: 1.3,
  played: 3,
  playedRandom: 0,
  perWeek: 12.5,
  weeksLeft,
  unseenByLevel: null,
  shortLevels: [],
  low: false,
});

describe('shortRunway (A4)', () => {
  test('under two weeks only, and never a pack nothing takes from', () => {
    expect(shortRunway([fresh('A', 1.9), fresh('B', 2), fresh('C', null), fresh('D', 0)]).map((r) => r.title)).toEqual(['A', 'D']);
  });
});

describe('summarise (A3, A4)', () => {
  const quiet = {
    now: NOW,
    rounds: [
      { packId: 'general', finishedAt: NOW - DAY, seats: 7 },
      { packId: 'general', finishedAt: NOW - 2 * DAY, seats: 11 },
      { packId: 'tunes', finishedAt: NOW - 3 * DAY, seats: 5 },
      { packId: 'tunes', finishedAt: NOW - 10 * DAY, seats: 9 },
    ],
    titles: { general: 'General Knowledge', tunes: 'Name that Tune' },
    errors: [row('Answers stopped reaching this device (Missing or insufficient permissions)', 40)],
    reports: [] as ReportRow[],
    freshness: [fresh('General Knowledge', 9)],
    season: 'season-2',
    vault: { commit: 'dfd093f0000', run: '50135404333', at: Date.UTC(2026, 11, 17, 19, 13), added: 0, changed: 0 },
  };

  test('green and silent: the week, nothing new, nothing short', () => {
    const verdict = summarise(quiet);
    const text = verdict.lines.join('\n');
    expect(verdict.ok).toBe(true);
    expect(text).toContain('### Ops: the week — green');
    expect(text).toContain('3 round(s), 23 seat(s), the biggest room 11');
    expect(text).toContain('General Knowledge: 2');
    expect(summarise({ ...quiet, rounds: [{ packId: 'random', finishedAt: NOW - DAY, seats: 4 }] }).lines.join('\n'))
      .toContain('Random Round: 1');
    expect(text).toContain('Last seeded from `dfd093f`');
  });

  test('red on a new error kind', () => {
    const verdict = summarise({ ...quiet, errors: [...quiet.errors, row('A brand new failure', 1)] });
    expect(verdict.ok).toBe(false);
    expect(verdict.alerts).toEqual(['1 error kind(s) not seen in the 182 days before this week']);
    expect(verdict.lines.join('\n')).toContain('**New** · 1 × `A brand new failure`');
  });

  test('red on a played pack under two weeks', () => {
    const verdict = summarise({ ...quiet, freshness: [fresh('Catchphrase', 1.5)] });
    expect(verdict.ok).toBe(false);
    expect(verdict.lines.join('\n')).toContain('Catchphrase: 20 unasked of 100, 12.5 a week, 1.5 week(s) left');
    expect(summarise({ ...quiet, freshness: [fresh('General Knowledge', 9)], runwayWeeks: 10 }).ok).toBe(false);
  });

  test('never prints a room code or a device: the log is public', () => {
    const verdict = summarise({ ...quiet, errors: [row('A brand new failure', 1, { room: 'ZQX9PL', device: 'android' })] });
    const text = verdict.lines.join('\n');
    expect(text).not.toContain('ZQX9PL');
    expect(text).not.toContain('android');
  });

  const report = (overrides: Partial<ReportRow> = {}): ReportRow => ({
    build: 'index-abc',
    device: 'windows',
    room: 'ZQX9PL',
    phase: 'finished',
    error: 'A report-only error line',
    note: 'Jo Bloggs says the scores froze',
    at: NOW - DAY,
    ...overrides,
  });

  test('red on a problem report, and the public log counts it without the note, room or error', () => {
    const verdict = summarise({ ...quiet, reports: [report()] });
    const text = verdict.lines.join('\n');
    expect(verdict.ok).toBe(false);
    expect(verdict.alerts).toEqual(['1 problem report(s) from players']);
    expect(text).toContain('- 1 report(s) · finished · 1 build(s).');
    for (const secret of ['Jo Bloggs', 'ZQX9PL', 'report-only error', 'windows']) expect(text).not.toContain(secret);
  });

  test('a check-rules probe report or last week\'s report stays green', () => {
    const verdict = summarise({ ...quiet, reports: [report({ build: 'rules-check' }), report({ at: NOW - 8 * DAY })] });
    expect(verdict.ok).toBe(true);
    expect(verdict.lines.join('\n')).toContain('1 `check-rules` probe report(s) left out.');
  });

  test('says so when the vault has no record', () => {
    expect(summarise({ ...quiet, vault: null }).lines.join('\n')).toContain('No `ops/vault-seed` record');
  });
});
