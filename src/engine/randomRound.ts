/**
 * One round dealt from several packs.
 *
 * The room still has one `packId` — `random` — for the whole round. The
 * quizmaster's client samples the source packs and writes the question list
 * once; every other client renders that list and does not sample again.
 * Each question carries `sourcePack` so hold, bonus and sound follow the
 * question. See docs/decisions/random-round.md.
 */

import type { PackId, PackSummary, SealedQuestion } from '../questions/types';
import { PACK_META } from '../questions/types';
import {
  buildQuizQuestions,
  shuffle,
  type Level,
  type QuizQuestion,
  type Rng,
} from './state';

/**
 * What Random Round deals from, heaviest first (Greg, 15 December 2026).
 *
 * Out: Sleeves (retired with the pack: a cover bears almost no relation to the
 * album's title) and The Price Was Right (32% right inside Random Round, against
 * 25% for a blind guess). In: Theme Tunes, Name the Artist, General Knowledge
 * and Fine Art beside the four that played best. Higher or Lower was offered
 * and left out. docs/decisions/random-round.md has the numbers.
 *
 * The order is the weight order, which is also who takes a short round's places
 * and who wins a tie for an extra question.
 */
export const RANDOM_SOURCES = [
  'screens',
  'catchphrase',
  'tunes',
  'blanks',
  'themes',
  'artists',
  'general-knowledge',
  'picture',
] as const;

export type RandomSource = (typeof RANDOM_SOURCES)[number];

/**
 * How much of a round each source deals, after every source has had one
 * question (Greg, 15 December 2026: "weighted"). 4 for the three that play best
 * inside Random Round (On the box 82% right, Catchphrase 72%, Name that Tune 70%),
 * 2 for Blankety Blank (69%), Theme Tunes (54% on its own) and Name the Artist
 * (65% on its own, from one round), 1 for General Knowledge (46%) and Fine Art
 * (49 questions, the thinnest). A judgement on those numbers, not a fit to them:
 * 3/2/1 was tried first and dealt 2,2,2,2,2,2,2,1 in a round of 15, which is an
 * even split in all but name. 4/2/1 deals 3,2,2,2,2,2,1,1.
 */
export const RANDOM_WEIGHTS: Readonly<Record<RandomSource, number>> = {
  screens: 4,
  catchphrase: 4,
  tunes: 4,
  blanks: 2,
  themes: 2,
  artists: 2,
  'general-knowledge': 1,
  picture: 1,
};

/**
 * The longest a Theme Tunes clip may play inside Random Round. The pack itself
 * runs at ten seconds because a sung theme sings the programme's name
 * (`fixedDurationFor`); Random Round runs at the lobby's window, up to twenty.
 * The title audit listened over fifteen (docs/decisions/tv-themes.md: 108 of
 * 109 clean), so fifteen is as far as anything is known to be safe.
 */
export const THEME_CLIP_SECS = 15;

/**
 * The sources a Random Round may end on: the four that play best. The last
 * question carries the wager and the final, so it is never a lottery. Greg,
 * 20 October 2026, when a sleeve was last in seven of nine rounds; unchanged by
 * the 15 December sources, none of which joins these four.
 */
export const FINALE_SOURCES: readonly RandomSource[] = ['screens', 'tunes', 'catchphrase', 'blanks'];

export type RandomPools = { [S in RandomSource]: readonly SealedQuestion[] };

/**
 * One value per source. Spelt out key by key, so adding a source to
 * {@link RANDOM_SOURCES} fails the type check here until it is added below.
 */
export function perSource<T>(make: (source: RandomSource) => T): { [S in RandomSource]: T } {
  return {
    screens: make('screens'),
    catchphrase: make('catchphrase'),
    tunes: make('tunes'),
    blanks: make('blanks'),
    themes: make('themes'),
    artists: make('artists'),
    'general-knowledge': make('general-knowledge'),
    picture: make('picture'),
  };
}

export type RandomAsked = { [S in RandomSource]: ReadonlySet<string> };

const DIFFICULTY_RANK = { easy: 0, medium: 1, hard: 2 } as const;

/**
 * Which pack a question behaves as.
 *
 * An ordinary round leaves `sourcePack` unset and the room's pack stands, so
 * a Catchphrase round dealt before this field existed still holds its options
 * and pays its bonus. A random round writes the source, because `random` is
 * not itself Catchphrase, Name that Tune, or Sleeves.
 */
export function questionPack(
  roomPackId: PackId | null,
  question: { sourcePack?: PackId } | null | undefined,
): PackId | null {
  return question?.sourcePack ?? roomPackId;
}

/**
 * How many questions each source contributes, in the order of `weights`.
 *
 * Every source once, while the round is long enough to give everybody one;
 * the rest shared by weight, largest remainder first, ties to the earlier
 * source. A round shorter than the number of sources goes to the first ones.
 * Equal weights give the even split the deal always had: 15 over six sources
 * is 3,3,3,2,2,2. The written list is shuffled afterwards.
 */
export function quotasFor(count: number, weights: readonly number[]): number[] {
  const sources = weights.length;
  if (sources === 0 || count <= 0) return [];
  if (count < sources) return weights.map((_, index) => (index < count ? 1 : 0));
  const rest = count - sources;
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const exact = weights.map((weight) => (total > 0 ? (rest * weight) / total : 0));
  const quotas = exact.map((share) => 1 + Math.floor(share));
  let left = count - quotas.reduce((sum, quota) => sum + quota, 0);
  const byRemainder = exact
    .map((share, index) => ({ index, remainder: share - Math.floor(share) }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const { index } of byRemainder) {
    if (left <= 0) break;
    quotas[index] = (quotas[index] ?? 0) + 1;
    left -= 1;
  }
  return quotas;
}

/** Random Round's own shares: {@link quotasFor} over {@link RANDOM_WEIGHTS}. */
export function randomQuotas(count: number): number[] {
  return quotasFor(
    count,
    RANDOM_SOURCES.map((source) => RANDOM_WEIGHTS[source]),
  );
}

/** The round lengths the lobby offers, for the supply number below. */
const ROUND_LENGTHS = [10, 15, 20, 25] as const;

/**
 * How many questions the deal can take before its scarcest source runs out, at
 * the share each source is asked for: a source's depth over its share of the
 * round, at whichever offered length asks the most of it, and the least of
 * those. The lobby reads it as it reads a real pack's count, so a level the
 * scarcest source cannot fill reads as thin.
 */
function weightedCapacity(amounts: readonly number[]): number {
  let capacity = Number.POSITIVE_INFINITY;
  for (const length of ROUND_LENGTHS) {
    const quotas = randomQuotas(length);
    amounts.forEach((amount, index) => {
      const quota = quotas[index] ?? 0;
      if (quota > 0) capacity = Math.min(capacity, Math.floor((amount * length) / quota));
    });
  }
  return Number.isFinite(capacity) ? capacity : 0;
}

/**
 * The lobby row. Derived from the source rows already in the index, so
 * there is no `random.json` for a re-harvest to drop or the seal test to count.
 * Null when any source is missing — the button would promise a mix it cannot deal.
 */
export function randomPackSummary(packs: readonly PackSummary[]): PackSummary | null {
  const sources: PackSummary[] = [];
  for (const id of RANDOM_SOURCES) {
    const found = packs.find((pack) => pack.id === id);
    if (!found) return null;
    sources.push(found);
  }
  return {
    id: 'random',
    title: PACK_META.random.title,
    blurb: PACK_META.random.blurb,
    count: weightedCapacity(sources.map((pack) => pack.count)),
    counts: {
      easy: weightedCapacity(sources.map((pack) => pack.counts.easy)),
      medium: weightedCapacity(sources.map((pack) => pack.counts.medium)),
      hard: weightedCapacity(sources.map((pack) => pack.counts.hard)),
    },
  };
}

/** Appends the derived row, replacing one that was already listed. */
export function withRandomPack(packs: readonly PackSummary[]): PackSummary[] {
  const summary = randomPackSummary(packs);
  if (!summary) return [...packs];
  return [...packs.filter((pack) => pack.id !== 'random'), summary];
}

/**
 * The question a Random Round ends on, from one source.
 *
 * On The Ladder it is the hardest question that source has not served this
 * season, so the climb still finishes at the top. Only once the source has no
 * fresh question at all does it fall back to a repeat. Any other level takes
 * one question the way the rest of the round does.
 */
function dealFinale(
  pool: readonly SealedQuestion[],
  level: Level,
  rng: Rng,
  asked: ReadonlySet<string>,
): QuizQuestion | undefined {
  if (level !== 'ramp') return buildQuizQuestions(pool, 1, level, rng, asked)[0];
  const fresh = pool.filter((question) => !asked.has(question.id));
  for (const difficulty of ['hard', 'medium', 'easy'] as const) {
    const [pick] = buildQuizQuestions(fresh, 1, difficulty, rng);
    if (pick) return pick;
  }
  return buildQuizQuestions(pool, 1, 'hard', rng, asked)[0] ?? buildQuizQuestions(pool, 1, 'mixed', rng, asked)[0];
}

/**
 * Which source the round ends on: one of {@link FINALE_SOURCES} that supplies
 * a question at all. On The Ladder, one that still has a fresh hard question
 * is preferred, so the last question is not a step down.
 */
function finaleSource(
  pools: RandomPools,
  asked: RandomAsked,
  quotas: readonly number[],
  level: Level,
  rng: Rng,
): RandomSource | undefined {
  const supplying = FINALE_SOURCES.filter((source) => (quotas[RANDOM_SOURCES.indexOf(source)] ?? 0) > 0);
  const climbing = supplying.filter((source) =>
    pools[source].some((question) => question.difficulty === 'hard' && !asked[source].has(question.id)),
  );
  const choices = level === 'ramp' && climbing.length > 0 ? climbing : supplying;
  return choices[Math.floor(rng() * choices.length)];
}

/**
 * A question as Random Round deals it: marked with its source, and a theme
 * clip cut at {@link THEME_CLIP_SECS} whatever the room's window.
 */
function dealtFrom(source: RandomSource, question: QuizQuestion): QuizQuestion {
  const dealt: QuizQuestion = { ...question, sourcePack: source };
  if (source === 'themes') {
    dealt.previewSeconds = Math.min(question.previewSeconds ?? THEME_CLIP_SECS, THEME_CLIP_SECS);
  }
  return dealt;
}

/**
 * Deals one mixed round.
 *
 * Each source is sampled with the same `buildQuizQuestions` a single pack
 * uses, including its asked-history, then the list is shuffled. The Ladder
 * is the exception: sampling each source as its own ramp of two or three
 * questions is one easy and one hard, so the round samples mixed and is
 * then ordered gentle to fiendish. The shuffle still runs first, so within
 * a difficulty the types stay mixed. Both orders are a pure function of
 * `rng`; the room stores the result, and that stored list is what the
 * other clients render.
 *
 * The last question is dealt apart, from {@link FINALE_SOURCES}, and counts
 * against that source's share, so every source still supplies what
 * {@link quotasFor} says.
 */
export function dealRandomRound(
  pools: RandomPools,
  asked: RandomAsked,
  count: number,
  level: Level,
  rng: Rng,
): QuizQuestion[] {
  const quotas = randomQuotas(count);
  const ending = finaleSource(pools, asked, quotas, level, rng);
  const dealt: QuizQuestion[] = [];
  let finale: QuizQuestion | undefined;

  for (const [index, source] of RANDOM_SOURCES.entries()) {
    let wanted = quotas[index] ?? 0;
    if (wanted === 0) continue;
    let pool = pools[source];
    if (source === ending) {
      finale = dealFinale(pool, level, rng, asked[source]);
      if (finale) {
        const finaleId = finale.id;
        finale = dealtFrom(source, finale);
        wanted -= 1;
        pool = pool.filter((question) => question.id !== finaleId);
      }
    }
    const selectionLevel: Level = level === 'ramp' ? 'mixed' : level;
    const questions = buildQuizQuestions(pool, wanted, selectionLevel, rng, asked[source]);
    for (const question of questions) {
      dealt.push(dealtFrom(source, question));
    }
  }

  const mixed = shuffle(dealt, rng);
  const ordered =
    level === 'ramp'
      ? mixed.sort((a, b) => DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[b.difficulty])
      : mixed;
  return finale ? [...ordered, finale] : ordered;
}
