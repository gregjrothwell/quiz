/**
 * The answers, as data in the repo: `content/answers/<pack>.json`, one file per
 * pack, question id → the text of the right option.
 *
 * Until 17 December 2026 they lived in two gitignored caches on one laptop
 * (`.cache/vault.json`, `.cache/hand-vault.json`), and 12 of them in no file at
 * all — only in the live vault. Committing them is D23
 * (docs/decisions/questions-as-data.md): CI seeds the vault from these files on
 * merge, so going live needs no key and no script run in the right order.
 *
 * **Never under `public/`**, which Vite copies into the site, and never imported
 * from `src/`, which would put them in the bundle. `content-imports.test.ts`
 * holds the second line; `src/questions/seal.test.ts` the first.
 *
 * Pure apart from the two file helpers at the bottom, so the checks CI runs can
 * be tested offline.
 */

import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const ANSWERS_DIR = join(import.meta.dirname, '..', 'content', 'answers');

/** Question id → answer text. */
export type Answers = Record<string, string>;

/**
 * Packs that have no answers by design. Survey Says' room is the answer
 * (`src/questions/types.ts`, docs/decisions/survey-says.md).
 */
export const UNANSWERED_PACKS: readonly string[] = ['survey'];

/**
 * Not a pack: the harnesses' own questions (`host-room`, `check-rules`), which
 * are in no pack but must still reveal. Ids and text match scripts/host-room.ts
 * and scripts/check-rules.ts.
 */
export const HARNESS_FILE = 'harness';

export interface PackQuestions {
  readonly id: string;
  readonly questions?: readonly { readonly id: string }[];
}

/** One file's text: keys sorted, one per line, so a diff shows exactly what moved. */
export function formatAnswers(answers: Readonly<Answers>): string {
  const sorted: Answers = {};
  for (const id of Object.keys(answers).sort()) sorted[id] = answers[id] as string;
  return `${JSON.stringify(sorted, null, 1)}\n`;
}

export interface Merged {
  readonly answers: Answers;
  /** Ids two files answer differently. Either one could be the stale one. */
  readonly conflicts: readonly string[];
}

/** Every file's answers in one map. An id may appear in two packs, never with two answers. */
export function mergeAnswerFiles(files: Readonly<Record<string, Readonly<Answers>>>): Merged {
  const answers: Answers = {};
  const conflicts = new Set<string>();
  for (const name of Object.keys(files).sort()) {
    for (const [id, answer] of Object.entries(files[name] ?? {})) {
      const seen = answers[id];
      if (seen !== undefined && seen !== answer) conflicts.add(id);
      else answers[id] = answer;
    }
  }
  return { answers, conflicts: [...conflicts].sort() };
}

export interface Gap {
  readonly pack: string;
  readonly id: string;
}

/**
 * Questions that would stall at the reveal: in a published pack, with no
 * answer to seed. Ids only, never an answer — this list is printed by CI, whose
 * logs are public.
 */
export function unanswered(packs: readonly PackQuestions[], answers: Readonly<Answers>): Gap[] {
  const gaps: Gap[] = [];
  for (const pack of packs) {
    if (UNANSWERED_PACKS.includes(pack.id)) continue;
    for (const { id } of pack.questions ?? []) {
      if (answers[id] === undefined) gaps.push({ pack: pack.id, id });
    }
  }
  return gaps;
}

export interface AnswerDiff {
  /** Ids with no answer at the baseline. */
  readonly added: readonly string[];
  /** Ids whose answer differs from the baseline's: a corrected answer. */
  readonly changed: readonly string[];
}

/**
 * What a seed must write to move the vault from `before` to `after`. Nothing is
 * ever deleted: an id that disappears leaves an orphan in the vault, which is
 * harmless (docs/decisions/vault.md, "Adding questions later").
 */
export function diffAnswers(before: Readonly<Answers>, after: Readonly<Answers>): AnswerDiff {
  const added: string[] = [];
  const changed: string[] = [];
  for (const [id, answer] of Object.entries(after)) {
    const was = before[id];
    if (was === undefined) added.push(id);
    else if (was !== answer) changed.push(id);
  }
  return { added: added.sort(), changed: changed.sort() };
}

/** Which files a set of ids comes from, for a summary that names packs and never answers. */
export function filesTouched(
  files: Readonly<Record<string, Readonly<Answers>>>,
  ids: readonly string[],
): string[] {
  const wanted = new Set(ids);
  return Object.keys(files)
    .filter((name) => Object.keys(files[name] ?? {}).some((id) => wanted.has(id)))
    .sort();
}

/** One pack's answers as committed, or none if the pack has no file yet. */
export async function readPackAnswers(name: string, dir: string = ANSWERS_DIR): Promise<Answers> {
  const raw = await readFile(join(dir, `${name}.json`), 'utf8').catch(() => null);
  return raw === null ? {} : (JSON.parse(raw) as Answers);
}

/**
 * True when this CI run is older than the one that last seeded the vault, so it
 * must not write: its answers are older, and writing them would undo a newer
 * correction. GitHub numbers runs in the order they are created, and a re-run
 * keeps its number. Anything not a run number (a local run) is never stale.
 */
export function staleRun(thisRun: string | undefined, lastRun: string | undefined): boolean {
  if (!thisRun || !lastRun || !/^\d+$/.test(thisRun) || !/^\d+$/.test(lastRun)) return false;
  return BigInt(thisRun) < BigInt(lastRun);
}

/** Every file under `content/answers/`, by name without `.json`. */
export async function readAnswerFiles(dir: string = ANSWERS_DIR): Promise<Record<string, Answers>> {
  const files: Record<string, Answers> = {};
  for (const entry of (await readdir(dir)).filter((name) => name.endsWith('.json')).sort()) {
    files[entry.slice(0, -'.json'.length)] = JSON.parse(await readFile(join(dir, entry), 'utf8')) as Answers;
  }
  return files;
}

/** Writes one pack's answers, replacing the file: a pack's file holds exactly that pack's questions. */
export async function writeAnswerFile(name: string, answers: Readonly<Answers>, dir: string = ANSWERS_DIR): Promise<void> {
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, `${name}.json`), formatAnswers(answers), 'utf8');
}
