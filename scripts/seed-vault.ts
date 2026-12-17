/**
 * Uploads the answers to Firestore from this Mac. Run with:
 *
 *   npm run seed-vault -- --pack screens
 *
 * **Not the way answers go live any more.** Since PROJ-241 (17 December 2026),
 * CI's `vault` job writes every new or changed answer on merge, before the site
 * deploys (`scripts/vault-ci.ts`, docs/decisions/questions-as-data.md). This is
 * the fallback for when that job cannot run, and the way to fill an emulator.
 *
 * Answers come from `content/answers/`, committed beside the packs. The packs
 * under `public/packs/` ship without them; nothing can read the vault
 * afterwards — see the `vault` block in firestore.rules — but security rules
 * can, which is what lets the reveal check an asserted answer without ever
 * handing one out.
 *
 * Needs a service account (`GOOGLE_APPLICATION_CREDENTIALS`, under `.secrets/`).
 * It bypasses the rules, so nothing needs publishing and the game stays up while
 * it runs, and it can read the vault, so a top-up writes only what is new and
 * says what changed. The anonymous path that needed a seeding ruleset pasted
 * into the console was deleted with PROJ-241 (Greg's call 5).
 *
 * Without `--pack` it reads every answer in the vault to work out what is new —
 * one read each, from the same 50,000 a day the office plays on. With it, it
 * reads only that pack's ids. See `vault-scope.ts`.
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cert, initializeApp as initAdmin, type ServiceAccount } from 'firebase-admin/app';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { mergeAnswerFiles, readAnswerFiles } from './answers';
import { packArgs, scopeToPacks, type PackIds } from './vault-scope';

const PACKS_DIR = join(import.meta.dirname, '..', 'public', 'packs');

/** Firestore's own cap on a batched write. */
const BATCH_SIZE = 500;

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set — run with --env-file=.env.local`);
  return value;
}

async function loadAnswers(): Promise<Record<string, string>> {
  const { answers, conflicts } = mergeAnswerFiles(await readAnswerFiles());
  if (conflicts.length > 0) {
    throw new Error(`${conflicts.length} question(s) answered differently by two files in content/answers/: `
      + `${conflicts.slice(0, 5).join(', ')}. Rebuild the packs before seeding.`);
  }
  return answers;
}

async function loadPack(id: string): Promise<PackIds> {
  const raw = await readFile(join(PACKS_DIR, `${id}.json`), 'utf8').catch(() => null);
  if (raw === null) throw new Error(`No pack called "${id}" in public/packs/.`);
  return JSON.parse(raw) as PackIds;
}

/**
 * The answers this run is responsible for: all of them, or only the named
 * packs'. A named pack with a question the cache cannot answer stops the run —
 * seeding round it would leave a pack that stalls at the reveal and a report
 * that says "done".
 */
async function answersInScope(packIds: readonly string[]): Promise<Record<string, string>> {
  const answers = await loadAnswers();
  if (packIds.length === 0) return answers;

  const packs = await Promise.all(packIds.map(loadPack));
  const { answers: scoped, missing } = scopeToPacks(answers, packs);
  if (missing.length > 0) {
    throw new Error(
      `${missing.length} question(s) in ${packIds.join(', ')} have no answer in the cache: `
        + `${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ', …' : ''}. `
        + 'Rebuild the pack, which writes its answers file too, before seeding.',
    );
  }
  return scoped;
}

interface Outcome {
  added: number;
  changed: number;
  unchanged: number;
}

/**
 * The privileged path. Reads what is already there, writes only the difference,
 * and reports it — a top-up after a harvest should say "412 new", not silently
 * rewrite four thousand documents that were already correct.
 *
 * A *changed* answer is worth calling out separately. Ids are a hash of the
 * question text, so an id that already exists with a different answer means the
 * upstream source revised the answer to a question we are already asking.
 */
async function seedAsAdmin(
  keyPath: string,
  answers: Record<string, string>,
  scoped: boolean,
): Promise<Outcome> {
  const key = JSON.parse(await readFile(keyPath, 'utf8')) as ServiceAccount;
  const app = initAdmin({ credential: cert(key) }, 'seed-vault-admin');
  const db = getAdminFirestore(app);

  const existing = new Map<string, string>();

  if (scoped) {
    // One read per id in scope, and no more: `getAll` fetches exactly these.
    const ids = Object.keys(answers);
    for (let start = 0; start < ids.length; start += BATCH_SIZE) {
      const refs = ids.slice(start, start + BATCH_SIZE).map((id) => db.collection('vault').doc(id));
      for (const document of await db.getAll(...refs)) {
        if (document.exists) existing.set(document.id, (document.data() as { a?: string }).a ?? '');
      }
    }
    console.log(`Read ${ids.length} vault ids; ${existing.size} already there.`);
  } else {
    const snapshot = await db.collection('vault').get();
    for (const document of snapshot.docs) {
      existing.set(document.id, (document.data() as { a?: string }).a ?? '');
    }
    console.log(
      `Vault currently holds ${existing.size} answers — that was ${existing.size} reads `
        + `of the 50,000 free today. For a top-up, \`--pack <id>\` reads only that pack.`,
    );
  }

  const pending = Object.entries(answers).filter(([id, a]) => existing.get(id) !== a);
  const changed = pending.filter(([id]) => existing.has(id));

  if (pending.length === 0) {
    return { added: 0, changed: 0, unchanged: Object.keys(answers).length };
  }

  for (let start = 0; start < pending.length; start += BATCH_SIZE) {
    const batch = db.batch();
    for (const [id, a] of pending.slice(start, start + BATCH_SIZE)) {
      batch.set(db.collection('vault').doc(id), { a });
    }
    await batch.commit();
    const done = Math.min(start + BATCH_SIZE, pending.length);
    process.stdout.write(`\r  ${done} / ${pending.length} written…`);
  }
  process.stdout.write('\n');

  return {
    added: pending.length - changed.length,
    changed: changed.length,
    unchanged: Object.keys(answers).length - pending.length,
  };
}

async function main(): Promise<void> {
  const keyPath = required('GOOGLE_APPLICATION_CREDENTIALS');
  const projectId = required('VITE_FIREBASE_PROJECT_ID');

  const packIds = packArgs(process.argv);
  const answers = await answersInScope(packIds);

  console.log(
    `Seeding the vault in ${projectId}`
      + (packIds.length > 0 ? `, ${packIds.join(', ')} only.` : '.'),
  );

  console.log(`Using the service account at ${keyPath} — no rules to publish.\n`);
  const outcome = await seedAsAdmin(keyPath, answers, packIds.length > 0);

  if (outcome.added === 0 && outcome.changed === 0) {
    console.log(`\nNothing to do — all ${outcome.unchanged} answers are already correct.`);
  } else {
    console.log(`\nDone. ${outcome.added} added, ${outcome.changed} changed, `
      + `${outcome.unchanged} already correct.`);
  }

  process.exit(0);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`\nseed-vault failed: ${message}`);
  process.exit(1);
});
