import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fixedDurationFor, HAND_BUILT_PACK_IDS, isRetiredPack, PACK_IDS, packNeedsSound, RETIRED_PACK_IDS } from './types';

describe('packNeedsSound', () => {
  test('only the packs that play a sound need the mute gate', () => {
    expect(packNeedsSound('melody')).toBe(true);
    expect(packNeedsSound('tunes')).toBe(true);
    // A song from the album arrives halfway through a sleeve. A muted player can
    // still answer from the cover, but would miss a clue the rest of the room
    // hears — Greg, 29 September 2026. See docs/decisions/sleeves-song.md.
    expect(packNeedsSound('sleeves')).toBe(true);
    expect(packNeedsSound('artists')).toBe(true);
    expect(packNeedsSound('themes')).toBe(true);
    // Tunes and sleeves are dealt into it, so a muted quizmaster must not start.
    expect(packNeedsSound('random')).toBe(true);
    expect(packNeedsSound('flags')).toBe(false);
    expect(packNeedsSound('picture')).toBe(false);
    expect(packNeedsSound('screens')).toBe(false);
    expect(packNeedsSound('music')).toBe(false);
  });
});

describe('fixedDurationFor', () => {
  test('Name that Tune is always played on ten seconds', () => {
    // Greg, 30 September 2026: on fifteen, round `SQ8V`'s clips sang their own
    // titles. Ten is enough music to place a song.
    expect(fixedDurationFor('tunes')).toBe(10);
  });

  test('Theme Tunes is always played on ten seconds', () => {
    // Greg, 24 October 2026: a sung theme sings the programme's name.
    expect(fixedDurationFor('themes')).toBe(10);
  });

  test('every other pack keeps the lobby\'s choice', () => {
    for (const id of PACK_IDS) {
      // Higher or Lower is ten seconds too: src/questions/higher.test.ts.
      if (id === 'tunes' || id === 'themes' || id === 'higher') continue;
      expect(fixedDurationFor(id)).toBeNull();
    }
  });
});

describe('PACK_IDS', () => {
  test('hand-built ids are a subset of the lobby list', () => {
    for (const id of HAND_BUILT_PACK_IDS) {
      expect(PACK_IDS).toContain(id);
    }
  });
});

describe('retired packs', () => {
  // Sleeves, 15 Dec 2026: a cover bears almost no relation to the album's title.
  const index = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../public/packs/index.json'), 'utf8')) as {
    id: string;
  }[];

  test('Sleeves is retired', () => {
    expect(isRetiredPack('sleeves')).toBe(true);
    expect(isRetiredPack('screens')).toBe(false);
  });

  test('a retired pack stays a pack id, because kept rounds and the season name it', () => {
    for (const id of RETIRED_PACK_IDS) expect(PACK_IDS as readonly string[]).toContain(id);
  });

  test('a retired pack is not in the published index, so the lobby never offers it', () => {
    for (const id of RETIRED_PACK_IDS) expect(index.map((row) => row.id)).not.toContain(id);
    expect(index.length).toBeGreaterThan(10);
  });
});
