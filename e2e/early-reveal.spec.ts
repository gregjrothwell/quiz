import { expect, test } from '@playwright/test';

import { answersLanded } from './answers';
import { readRoom, twoSeats } from './cannonRounds';
import { isolateFiles } from './isolate';
import { setRound } from './lobby';
import { admin, seedVault, until } from './nodeClient';

isolateFiles();

/**
 * The early reveal through the app and the rules as published
 * (docs/decisions/early-reveal.md): two browsers on a twenty-second question.
 * When both lock in, the reveal lands long before the clock would have run out.
 * When one holds back, the room waits for the clock, as every round did before.
 */

const WINDOW_MS = 20_000;

test('everyone locked in reveals at once; anyone still out keeps the clock', async ({ browser }) => {
  test.setTimeout(180_000);

  const { host, other: bea, code } = await twoSeats(browser);
  await host.locator('button.pack', { has: host.locator('.pack__title', { hasText: 'General Knowledge' }) }).click();
  await setRound(host, { questions: 10, picks: ['20 seconds'] });
  await host.getByRole('button', { name: 'Start the show' }).click();
  const start = host.getByRole('button', { name: 'Start the round' });
  if (await start.waitFor({ timeout: 5_000 }).then(() => true, () => false)) await start.click();
  await until(() => readRoom(code), (room) => room.phase === 'question', 30_000);
  await seedVault(code);

  const opens = (index: number) =>
    until(() => readRoom(code), (room) => room.phase === 'question' && room.index === index, 30_000);
  const openedAtMs = async (): Promise<number> =>
    ((await admin().doc(`rooms/${code}`).get()).get('openedAt') as { toMillis: () => number }).toMillis();
  const revealedAtMs = async (index: number): Promise<number> => {
    await until(() => readRoom(code), (room) => room.phase === 'reveal' && room.index === index, WINDOW_MS + 30_000);
    return Date.now();
  };

  // #given question one, and both players lock in straight away
  await opens(0);
  await Promise.all([answersLanded(host), answersLanded(bea)]);
  for (const page of [host, bea]) {
    await page.keyboard.press('a');
    await page.keyboard.press('Enter');
  }

  // #then the reveal comes well inside the twenty seconds
  const firstOpened = await openedAtMs();
  const firstTook = (await revealedAtMs(0)) - firstOpened;
  console.log(`early reveal: question one revealed ${String(firstTook)}ms after it opened, window ${String(WINDOW_MS)}ms`);
  expect(firstTook).toBeLessThan(WINDOW_MS - 5_000);
  await expect(bea.locator('.tile--correct')).toBeVisible({ timeout: 10_000 });

  // #when on question two only Bea locks in
  await host.getByRole('button', { name: 'Next question' }).click();
  await opens(1);
  await answersLanded(bea);
  await bea.keyboard.press('a');
  await bea.keyboard.press('Enter');

  // #then the room is still on the question well after Bea's lock, and reveals on the clock
  const secondOpened = await openedAtMs();
  await host.waitForTimeout(Math.max(0, secondOpened + WINDOW_MS - 6_000 - Date.now()));
  expect((await readRoom(code)).phase).toBe('question');
  const secondTook = (await revealedAtMs(1)) - secondOpened;
  console.log(`early reveal: question two (one seat out) revealed ${String(secondTook)}ms after it opened`);
  expect(secondTook).toBeGreaterThanOrEqual(WINDOW_MS - 1_000);
});
