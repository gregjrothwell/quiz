import { expect, test } from '@playwright/test';

import { playToFinal, readRoom, seat, startRound, twoSeats } from './cannonRounds';
import { isolateFiles } from './isolate';
import { until } from './nodeClient';

isolateFiles();

/**
 * The quizmaster's lock through the app and the rules as published (PROJ-236,
 * D22 and D39): a six-character room, locked from the quizmaster's screen. A
 * stranger with the code is turned away with the reason; a seated player who
 * reloads is back in their seat; the round plays to the finish locked. Then the
 * quizmaster opens it and the stranger walks in.
 */
test('a locked room keeps strangers out, keeps its own players, and plays to the end', async ({ browser }) => {
  test.setTimeout(300_000);

  // #given a room with a quizmaster and one player, open, as every room starts
  const { host, other: bea, code } = await twoSeats(browser);
  expect(code).toMatch(/^[A-Z0-9]{6}$/);
  await expect(host.getByRole('status').filter({ hasText: 'Room open' })).toBeVisible();
  // Only the quizmaster has the switch.
  await expect(bea.getByRole('button', { name: 'Lock the room' })).toHaveCount(0);

  // #when the quizmaster locks it
  await host.getByRole('button', { name: 'Lock the room' }).click();
  await until(() => readRoom(code), (room) => (room as { locked?: boolean }).locked === true);
  await expect(host.getByRole('status').filter({ hasText: 'Room locked' })).toBeVisible();

  // #then a stranger with the code is told why, and is not seated
  const cal = await seat(browser, 'Cal');
  await cal.getByPlaceholder('––––').fill(code);
  await cal.getByRole('button', { name: 'Join the round' }).click();
  await expect(cal.getByText('This room is locked. Ask the quizmaster to unlock it.')).toBeVisible();
  expect(Object.values((await readRoom(code)).players).map((player) => player.name)).not.toContain('Cal');

  // #and a seated player who reloads is back in their seat
  await bea.reload();
  await expect(bea.getByText('Vote for a set')).toBeVisible({ timeout: 20_000 });
  expect(Object.keys((await readRoom(code)).players)).toHaveLength(2);

  // #and the round plays to the finish, still locked
  await startRound(host, code, []);
  const finished = await playToFinal(host, [host, bea], code);
  expect(finished.phase).toBe('finished');
  expect((finished as { locked?: boolean }).locked).toBe(true);

  // #when the quizmaster opens it again, the stranger walks in
  await host.getByRole('button', { name: 'Unlock' }).click();
  await until(() => readRoom(code), (room) => (room as { locked?: boolean }).locked !== true);
  await cal.getByRole('button', { name: 'Join the round' }).click();
  await until(() => readRoom(code), (room) => Object.values(room.players).some((player) => player.name === 'Cal'));
});
