import { expect, test } from '@playwright/test';

import { MONTH_NAMES } from '../src/questions/types';
import { answersLanded } from './answers';
import { seat } from './cannonRounds';
import { isolateFiles } from './isolate';
import { openPickers, packCard, setRound } from './lobby';
import { admin, seedVault, until } from './nodeClient';

isolateFiles();

/**
 * Full Fat Quiz of the Year 2026, end to end (A9, PROJ-245,
 * docs/decisions/quiz-of-the-year.md): the lobby shuts the Ladder for it, a
 * round of twenty from the published pack covers all twelve months in calendar
 * order, and the chip on screen walks with it through reveals that score.
 *
 * **Blind.** This reads months and booleans only: the room's categories, the
 * chip's text and the score. Never a prompt or an option, and nothing is
 * logged. The vault is the harness's (`seedVault`: A is right), not the pack's.
 */

interface YearRoom {
  phase: string;
  index: number;
  questions: { category: string }[];
  scores?: Record<string, number>;
}

async function readYearRoom(code: string): Promise<YearRoom> {
  return (await admin().doc(`rooms/${code}`).get()).data() as YearRoom;
}

function monthOf(category: string): number {
  return MONTH_NAMES.indexOf(category as (typeof MONTH_NAMES)[number]);
}

test('Quiz of the Year walks the months in order, with no Ladder', async ({ browser }) => {
  test.setTimeout(120_000);

  const host = await seat(browser, 'Ada');
  await host.getByRole('button', { name: 'Start a new room' }).click();
  const code = ((await host.getByLabel(/Room code [A-Z0-9]{6}/).getAttribute('aria-label')) ?? '').replace('Room code ', '');

  // First on the show shelf. textContent, because titles are uppercased in CSS.
  const titles = await host.locator('.pack__title').evaluateAll((nodes) => nodes.map((node) => node.textContent ?? ''));
  expect(titles[0]).toBe('Full Fat Quiz of the Year 2026');

  // #given the year pack picked: the Ladder has nothing to offer it
  await packCard(host, 'Full Fat Quiz of the Year 2026').click();
  await openPickers(host);
  await expect(host.locator('button.pick', { hasText: 'The Ladder' })).toBeDisabled();
  await setRound(host, { questions: 20, picks: ['As it comes', '10 seconds'] });

  // #when the round starts
  await host.getByRole('button', { name: 'Start the show' }).click();
  const start = host.getByRole('button', { name: 'Start the round' });
  if (await start.waitFor({ timeout: 5_000 }).then(() => true, () => false)) await start.click();
  const room = await until(() => readYearRoom(code), (r) => r.phase === 'question', 30_000);
  await seedVault(code);

  // #then twenty, every month, none three times, January first and December last
  const months = room.questions.map((question) => monthOf(question.category));
  expect(months).toHaveLength(20);
  expect(months.every((month) => month >= 0)).toBe(true);
  expect(months).toEqual([...months].sort((a, b) => a - b));
  expect(new Set(months).size).toBe(12);
  const most = Math.max(...MONTH_NAMES.map((_, m) => months.filter((month) => month === m).length));
  expect(most).toBe(2);

  // #and the chip walks with it through two questions, each revealing and scoring
  for (const index of [0, 1]) {
    await until(() => readYearRoom(code), (r) => r.phase === 'question' && r.index === index, 30_000);
    const chip = host.locator('.chip', { hasText: room.questions[index]?.category ?? '' });
    await expect(chip.first()).toBeVisible();
    await answersLanded(host);
    await host.keyboard.press('a');
    await host.keyboard.press('Enter');
    const revealed = await until(
      () => readYearRoom(code),
      (r) => r.index === index && (r.phase === 'reveal' || r.phase === 'scoreboard'),
      30_000,
    );
    const total = Object.values(revealed.scores ?? {}).reduce((sum, score) => sum + score, 0);
    expect(total).toBeGreaterThan(0);
    const next = host.getByRole('button', { name: /Next question|Standings/ });
    if (index === 0 && (await next.first().waitFor({ timeout: 10_000 }).then(() => true, () => false))) {
      await next.first().click();
    }
  }
});
