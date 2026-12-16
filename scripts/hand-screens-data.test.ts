import { describe, expect, test } from 'vitest';
import { refusedKey, SCREEN_SPECS, SCREENS_REFUSED } from './hand-screens-data';

describe('On the box: titles refused by eye stay refused', () => {
  test('no spec answers with a title already refused', () => {
    /*
      #given every refusal recorded so far

      16 December 2026: four of the fifth batch's drafts had been refused in
      earlier batches, because the refusals lived only in prose. WALL·E and the
      Grand Budapest got past a contact sheet a second time.
    */
    const refused = new Set(Object.keys(SCREENS_REFUSED).map(refusedKey));

    // #then none of them is back
    const back = SCREEN_SPECS.filter((spec) => refused.has(refusedKey(spec.correct)));
    expect(back.map((spec) => spec.correct)).toEqual([]);
  });

  test('a refusal holds across punctuation and case', () => {
    // The fifth batch drafted WALL-E with a hyphen; the refusal is WALL·E.
    expect(refusedKey('WALL-E')).toBe(refusedKey('WALL·E'));
    expect(refusedKey("Bridget Jones's Diary")).toBe(refusedKey('Bridget Jones’s Diary'));
    expect(refusedKey('Ghosts')).not.toBe(refusedKey('Ghost'));
  });
});
