import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { FESTIVE_PACKS, isFestivePack } from '../questions/types';
import { Stage } from './Stage';

afterEach(cleanup);

/* The Christmas set (Greg, 18 Dec 2026): Quiz of the Year only, styling only. */
describe('Stage — the Christmas set', () => {
  test('a festive round dresses the stage and lets it snow', () => {
    const { container } = render(
      <Stage mood="question" festive>
        <p>Round</p>
      </Stage>,
    );
    const stage = container.querySelector('.stage');
    expect(stage?.getAttribute('data-season')).toBe('festive');
    expect(container.querySelector('.snow')?.getAttribute('aria-hidden')).toBe('true');
  });

  test('every other stage is the studio as it was', () => {
    const { container } = render(
      <Stage mood="question">
        <p>Round</p>
      </Stage>,
    );
    expect(container.querySelector('.stage')?.hasAttribute('data-season')).toBe(false);
    expect(container.querySelector('.snow')).toBeNull();
  });

  test('only Quiz of the Year is festive', () => {
    expect(FESTIVE_PACKS).toEqual(['year-2026']);
    expect(isFestivePack('year-2026')).toBe(true);
    for (const id of ['general-knowledge', 'random', 'screens', null, undefined]) {
      expect(isFestivePack(id)).toBe(false);
    }
  });
});
