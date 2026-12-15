import { expect, test } from '@playwright/test';

import { RANDOM_SOURCES, randomQuotas, THEME_CLIP_SECS } from '../src/engine/randomRound';
import { seat } from './cannonRounds';
import { isolateFiles } from './isolate';
import { setRound } from './lobby';
import { admin, until } from './nodeClient';

isolateFiles();

/**
 * Random Round as dealt by the app from the packs `dist/` publishes (Greg,
 * 15 Dec 2026; docs/decisions/random-round.md): eight sources by weight, a
 * theme clip cut at fifteen seconds, and no Sleeves or The Price Was Right —
 * in the deal or on the lobby's shelves.
 */
test('the lobby deals a weighted Random Round from eight packs, and offers no Sleeves', async ({ browser }) => {
  test.setTimeout(120_000);

  const host = await seat(browser, 'Ada');
  await host.getByRole('button', { name: 'Start a new room' }).click();
  const code = ((await host.getByLabel(/Room code [A-Z0-9]{6}/).getAttribute('aria-label')) ?? '').replace('Room code ', '');

  // Retired: not on any shelf. textContent, because the titles are uppercased in CSS.
  await expect(host.locator('.pack__title', { hasText: 'Random Round' })).toBeVisible();
  const titles = await host.locator('.pack__title').evaluateAll((nodes) => nodes.map((node) => node.textContent ?? ''));
  expect(titles).not.toContain('Sleeves');

  await host.locator('button.pack', { has: host.locator('.pack__title', { hasText: 'Random Round' }) }).click();
  await setRound(host, { questions: 10, picks: ['15 seconds'] });
  const soundOn = host.getByRole('button', { name: 'Turn sound on' });
  if (await soundOn.isVisible()) await soundOn.click();
  await host.getByRole('button', { name: 'Start the show' }).click();
  const start = host.getByRole('button', { name: 'Start the round' });
  if (await start.waitFor({ timeout: 5_000 }).then(() => true, () => false)) await start.click();

  const room = await until(
    () => admin().doc(`rooms/${code}`).get(),
    (snapshot) => snapshot.get('phase') === 'question',
    30_000,
  );
  const questions = room.get('questions') as { sourcePack?: string; previewSeconds?: number }[];
  expect(questions).toHaveLength(10);

  const shares = RANDOM_SOURCES.map((source) => questions.filter((question) => question.sourcePack === source).length);
  console.log(`random round: ${RANDOM_SOURCES.map((source, i) => `${source} ${String(shares[i])}`).join(', ')}`);
  expect(shares).toEqual(randomQuotas(10));
  for (const question of questions) expect(['sleeves', 'prices']).not.toContain(question.sourcePack);
  for (const theme of questions.filter((question) => question.sourcePack === 'themes')) {
    expect(theme.previewSeconds).toBeLessThanOrEqual(THEME_CLIP_SECS);
  }
});
