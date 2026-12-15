import { useEffect, useState } from 'react';
import { ratesFrom, type Rates } from '../engine/chaser';
import { withRandomPack } from '../engine/randomRound';
import { isRetiredPack } from '../questions/types';
import type {
  DifficultyCounts,
  PackId,
  PackSummary,
  SealedQuestion,
} from '../questions/types';

export type { PackSummary };

export function packUrl(file: string): string {
  // BASE_URL carries the '/quiz/' prefix that GitHub Pages serves the app under.
  return `${import.meta.env.BASE_URL}packs/${file}`;
}

/** Content-hashed stills live next to the sealed JSON. */
export function packImageUrl(filename: string): string {
  const safe = filename.replace(/^.*[/\\]/, '');
  return packUrl(`images/${safe}`);
}

/**
 * The index as it arrives over the wire. Pages caches these static files
 * independently, so a browser can hold a copy of `index.json` written before
 * per-difficulty counts existed. Treating them as optional here means an old
 * index costs the level picker its numbers rather than crashing the lobby.
 */
type RawPackSummary = Omit<PackSummary, 'counts'> & { counts?: Partial<DifficultyCounts> };

function withCounts(pack: RawPackSummary): PackSummary {
  const { easy = 0, medium = 0, hard = 0 } = pack.counts ?? {};
  return { ...pack, counts: { easy, medium, hard } };
}

/** Loads the committed pack index. No third-party domain is involved. */
export function usePackIndex(): { packs: PackSummary[]; error: string | null } {
  const [packs, setPacks] = useState<PackSummary[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetch(packUrl('index.json'))
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load question packs (${response.status})`);
        return response.json() as Promise<RawPackSummary[]>;
      })
      .then((loaded) => {
        // A browser can hold an index written before a pack was retired.
        if (!cancelled) setPacks(withRandomPack(loaded.filter((pack) => !isRetiredPack(pack.id)).map(withCounts)));
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Could not load packs');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { packs, error };
}

/**
 * The published packs carry the options but not the answer — see
 * `SealedQuestion`. A quizmaster's device loads one of these to build a round
 * and is no better informed than anybody else's.
 */
export async function loadPackQuestions(id: PackId): Promise<SealedQuestion[]> {
  const response = await fetch(packUrl(`${id}.json`));
  if (!response.ok) throw new Error(`Could not load the ${id} pack (${response.status})`);
  const pack = (await response.json()) as { questions: SealedQuestion[] };
  return pack.questions;
}

/**
 * The office's hit rates, for Beat the Chaser (`engine/chaser.ts`). Null when
 * the file is missing or not one: Mr Fries then plays to the office average.
 */
export async function loadRates(): Promise<Rates | null> {
  const response = await fetch(packUrl('rates.json'));
  if (!response.ok) return null;
  return ratesFrom(await response.json());
}
