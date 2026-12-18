/**
 * The ops job's pure half (PROJ-242, D26: docs/decisions/tracing.md). The
 * hourly site check and the Monday summary decide here, so `npm test` covers
 * every verdict; `scripts/ops.ts` only fetches, reads and prints.
 *
 * **Everything it prints is public.** The repository is public, and so is
 * every run's log and summary page. Counts, pack titles, build names and the
 * app's own messages only: never a player's name, a room code or a device
 * string. And a beacon message is text any signed-in client can write (the
 * `clientErrors` rule bounds its length, not its words), so it is printed
 * with addresses taken out, inside a code span that renders no link, cut short.
 */

import { PROBE_MESSAGE, realReports, type ErrorRow, type ReportRow } from './error-report';
import type { FreshnessRow } from './freshness-core';
import { buildFrom } from '../src/engine/clientError';

export const SITE = 'https://gregjrothwell.github.io/quiz/';

/**
 * How long after a deploy the live page may still be the previous build.
 * GitHub Pages serves `index.html` with `max-age=600`, and a Pages build sat
 * at "building" for 13 minutes on 21 October 2026. Longer than both, so a
 * deploy in flight is not an alarm and a hung one is.
 */
export const DEPLOY_GRACE_MS = 30 * 60_000;

/** A played pack with fewer weeks than this left unasked turns the summary red. */
export const RUNWAY_WEEKS = 2;

/** How far back an error kind must not appear to count as new. */
export const HISTORY_DAYS = 182;

export const WEEK_MS = 7 * 86_400_000;

/** One fetch. `status` 0 is a fetch that never got an answer. */
export interface Fetched {
  url: string;
  status: number;
  bytes: number;
}

/** What `gh-pages` holds: the `index.html` master last built, and when it was pushed. */
export interface Built {
  commit: string;
  /** Commit time, ms. */
  at: number;
  html: string;
}

export interface Verdict {
  ok: boolean;
  lines: string[];
}

function attribute(tag: string, name: string): string | null {
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(tag);
  return match ? (match[1] ?? match[2] ?? match[3] ?? null) : null;
}

/**
 * Every script and stylesheet `index.html` names, as absolute URLs, once each,
 * in the order it names them: `<script src>`, and `<link>` whose rel is
 * `stylesheet` or `modulepreload`. Icons and the manifest are not the game.
 */
export function assetsIn(html: string, base: string): string[] {
  const urls: string[] = [];
  for (const tag of html.match(/<(?:script|link)\b[^>]*>/gi) ?? []) {
    const isScript = /^<script/i.test(tag);
    const rel = (attribute(tag, 'rel') ?? '').toLowerCase().split(/\s+/);
    const value = isScript
      ? attribute(tag, 'src')
      : rel.includes('stylesheet') || rel.includes('modulepreload') ? attribute(tag, 'href') : null;
    if (!value) continue;
    const url = new URL(value, base).href;
    if (!urls.includes(url)) urls.push(url);
  }
  return urls;
}

/** `12 minutes`, `5 hours`, `3 days`: whichever reads plainly. */
export function ago(ms: number): string {
  const unit = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const mins = Math.max(0, Math.round(ms / 60_000));
  if (mins < 120) return unit(mins, 'minute');
  const hours = Math.round(mins / 60);
  return hours < 48 ? unit(hours, 'hour') : unit(Math.round(hours / 24), 'day');
}

/**
 * A2: the live `index.html` loads, every script and stylesheet it names loads,
 * and it is the one master last built. Anything else is red, except a live
 * page that is still the previous build within {@link DEPLOY_GRACE_MS} of a
 * deploy.
 */
export function judgeSite(input: {
  index: Fetched & { html: string };
  assets: readonly Fetched[];
  built: Built | null;
  now: number;
}): Verdict {
  const { index, assets, built, now } = input;
  const problems: string[] = [];
  const notes: string[] = [];

  if (index.status !== 200 || index.bytes === 0) {
    problems.push(`${index.url} answered ${index.status === 0 ? 'nothing' : `HTTP ${index.status}`}${index.status === 200 ? ', empty' : ''}`);
    return { ok: false, lines: problems.map((line) => `- **Red:** ${line}`) };
  }

  const names = assetsIn(index.html, index.url);
  if (names.length === 0) problems.push('`index.html` names no script or stylesheet');
  for (const asset of assets) {
    if (asset.status !== 200 || asset.bytes === 0) {
      problems.push(`${asset.url} answered ${asset.status === 0 ? 'nothing' : `HTTP ${asset.status}`}${asset.status === 200 ? ', empty' : ''}`);
    }
  }
  const unfetched = names.filter((url) => !assets.some((asset) => asset.url === url));
  if (unfetched.length > 0) problems.push(`not fetched: ${unfetched.join(', ')}`);

  const build = buildFrom(names.map((url) => new URL(url).pathname));
  notes.push(`Live build \`${build}\`: \`index.html\` and ${assets.length} script(s) and stylesheet(s) loaded`);

  if (!built) {
    problems.push('could not read what master last built (`gh-pages`)');
  } else if (built.html !== index.html) {
    const age = now - built.at;
    const what = `the live \`index.html\` is not the one master last built (\`gh-pages\` \`${built.commit.slice(0, 7)}\`, pushed ${ago(age)} ago)`;
    if (age >= 0 && age < DEPLOY_GRACE_MS) notes.push(`Deploying: ${what}; red after ${ago(DEPLOY_GRACE_MS)}`);
    else problems.push(what);
  } else {
    notes.push(`The one master last built (\`gh-pages\` \`${built.commit.slice(0, 7)}\`)`);
  }

  return {
    ok: problems.length === 0,
    lines: [...problems.map((line) => `- **Red:** ${line}`), ...notes.map((line) => `- ${line}`)],
  };
}

/**
 * The kind an error is, for "seen before": addresses and numbers taken out, so
 * a stale chunk after every deploy, or a count in a message, is one kind.
 */
export function errorKind(message: string): string {
  return message
    .replace(/\b(?:https?|wss?):\/\/\S+/gi, '<address>')
    .replace(/\b[\w.-]+\.(?:com|net|org|io|app|dev|co\.uk|uk)\b\S*/gi, '<address>')
    .replace(/\d+/g, '#')
    .replace(/\s+/g, ' ')
    .trim();
}

/** A kind as the public summary shows it: a code span, no backticks or controls inside, at most `max` characters. */
export function publicText(kind: string, max = 120): string {
  const visible = [...kind].map((char) => {
    const code = char.charCodeAt(0);
    return char === '`' || code < 0x20 || code === 0x7f ? ' ' : char;
  });
  const flat = visible.join('').replace(/\s+/g, ' ').trim();
  const cut = flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
  return `\`${cut}\``;
}

export interface KindLine {
  kind: string;
  count: number;
  rooms: number;
  builds: number;
  sources: string[];
  phases: string[];
  /** Not seen in the {@link HISTORY_DAYS} before this week. */
  isNew: boolean;
}

/**
 * This week's errors by kind, most frequent first, each marked new or not
 * against the rows before `weekStart`. `check-rules`' probe rows are left out
 * and counted (C1).
 */
export function weekKinds(rows: readonly ErrorRow[], weekStart: number): { kinds: KindLine[]; probes: number } {
  const before = new Set<string>();
  const week = new Map<string, { count: number; rooms: Set<string>; builds: Set<string>; sources: Set<string>; phases: Set<string> }>();
  let probes = 0;
  for (const row of rows) {
    if (row.message === PROBE_MESSAGE) {
      if (row.at >= weekStart) probes += 1;
      continue;
    }
    const kind = errorKind(row.message);
    if (row.at < weekStart) {
      before.add(kind);
      continue;
    }
    const entry = week.get(kind) ?? { count: 0, rooms: new Set(), builds: new Set(), sources: new Set(), phases: new Set() };
    entry.count += 1;
    if (row.room) entry.rooms.add(row.room);
    entry.builds.add(row.build);
    entry.sources.add(row.source);
    if (row.phase) entry.phases.add(row.phase);
    week.set(kind, entry);
  }
  const kinds = [...week.entries()].map(([kind, entry]): KindLine => ({
    kind,
    count: entry.count,
    rooms: entry.rooms.size,
    builds: entry.builds.size,
    sources: [...entry.sources].sort(),
    phases: [...entry.phases].sort(),
    isNew: !before.has(kind),
  }));
  kinds.sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind));
  return { kinds, probes };
}

/** A played pack with under {@link RUNWAY_WEEKS} of unasked questions at this fortnight's rate. */
export function shortRunway(rows: readonly FreshnessRow[], weeks = RUNWAY_WEEKS): FreshnessRow[] {
  return rows.filter((row) => row.weeksLeft !== null && row.weeksLeft < weeks);
}

export interface WeekRound {
  packId: string;
  finishedAt: number;
  seats: number;
}

export interface VaultSeed {
  commit: string | null;
  run: string | null;
  at: number | null;
  added: number | null;
  changed: number | null;
}

/** Everything the Monday summary says, and whether it is red (A3, A4). */
export function summarise(input: {
  now: number;
  rounds: readonly WeekRound[];
  titles: Readonly<Record<string, string>>;
  errors: readonly ErrorRow[];
  /** `problemReports` since the week began (or earlier: filtered here). */
  reports: readonly ReportRow[];
  freshness: readonly FreshnessRow[];
  season: string;
  vault: VaultSeed | null;
  runwayWeeks?: number;
}): Verdict & { alerts: string[] } {
  const { now, titles, freshness, season, vault, runwayWeeks = RUNWAY_WEEKS } = input;
  const weekStart = now - WEEK_MS;
  const alerts: string[] = [];
  const lines: string[] = [];

  const rounds = input.rounds.filter((round) => round.finishedAt >= weekStart);
  const seats = rounds.reduce((sum, round) => sum + round.seats, 0);
  const biggest = Math.max(0, ...rounds.map((round) => round.seats));
  const byPack = new Map<string, number>();
  for (const round of rounds) byPack.set(round.packId, (byPack.get(round.packId) ?? 0) + 1);
  lines.push('#### Rounds this week');
  lines.push(
    rounds.length === 0
      ? '- None kept.'
      : `- ${rounds.length} round(s), ${seats} seat(s), the biggest room ${biggest}. Test runs left out.`,
  );
  for (const [pack, count] of [...byPack.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    lines.push(`  - ${titles[pack] ?? (pack === 'random' ? 'Random Round' : pack)}: ${count}`);
  }

  const { kinds, probes } = weekKinds(input.errors, weekStart);
  const fresh = kinds.filter((kind) => kind.isNew);
  lines.push('', '#### Errors players saw this week');
  if (kinds.length === 0) lines.push('- None.');
  for (const kind of kinds) {
    const where = [kind.sources.join('/'), kind.phases.join('/') || 'no phase', `${kind.rooms} room(s)`, `${kind.builds} build(s)`];
    lines.push(`- ${kind.isNew ? '**New** · ' : ''}${kind.count} × ${publicText(kind.kind)} · ${where.join(' · ')}`);
  }
  if (probes > 0) lines.push(`- ${probes} \`check-rules\` probe row(s) left out.`);
  if (fresh.length > 0) alerts.push(`${fresh.length} error kind(s) not seen in the ${HISTORY_DAYS} days before this week`);
  lines.push('- Rooms and messages in full: `npm run read-errors -- --since 7d` on the Mac.');

  /*
    Problem reports (B1–B3). A count, the screens and the builds: never the
    note, the room or the last error, because the note is a player's own words
    and this log is public. Any report is red (A4): somebody said so.
  */
  const week = realReports(input.reports.filter((report) => report.at >= weekStart));
  lines.push('', '#### Problem reports');
  if (week.reports.length === 0) {
    lines.push('- None.');
  } else {
    const phases = [...new Set(week.reports.map((report) => report.phase ?? 'no room'))].join('/');
    const builds = new Set(week.reports.map((report) => report.build)).size;
    lines.push(`- ${week.reports.length} report(s) · ${phases} · ${builds} build(s).`);
    lines.push('- What they said: `npm run read-errors -- --since 7d` on the Mac.');
    alerts.push(`${week.reports.length} problem report(s) from players`);
  }
  if (week.probes > 0) lines.push(`- ${week.probes} \`check-rules\` probe report(s) left out.`);

  const short = shortRunway(freshness, runwayWeeks);
  lines.push('', `#### Packs under ${runwayWeeks} weeks' runway (${season}, at the last fortnight's rate)`);
  if (short.length === 0) lines.push('- None.');
  for (const row of short) {
    lines.push(`- ${row.title}: ${row.unseen} unasked of ${row.size}, ${row.perWeek} a week, ${row.weeksLeft ?? '—'} week(s) left`);
  }
  if (short.length > 0) alerts.push(`${short.length} played pack(s) under ${runwayWeeks} weeks' runway`);

  lines.push('', '#### The answer vault');
  if (!vault || !vault.commit) {
    lines.push('- No `ops/vault-seed` record.');
  } else {
    const when = vault.at === null ? 'at an unknown time' : new Date(vault.at).toISOString().slice(0, 16).replace('T', ' ') + 'Z';
    lines.push(`- Last seeded from \`${vault.commit.slice(0, 7)}\`, ${when}, run ${vault.run ?? '?'}: ${vault.added ?? '?'} added, ${vault.changed ?? '?'} changed.`);
  }

  const head = alerts.length === 0
    ? ['### Ops: the week — green', '']
    : ['### Ops: the week — red', '', ...alerts.map((alert) => `- **Red:** ${alert}`), ''];
  return { ok: alerts.length === 0, alerts, lines: [...head, ...lines] };
}
