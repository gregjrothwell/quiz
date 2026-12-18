/**
 * What each release changed, in words a player would use.
 *
 * Bundled rather than fetched: it is a few hundred bytes, it can never fail to
 * load, and a static file in `public/` would be one more thing that drifts from
 * the build that shipped it. The release PR adds its own entry, so the page says
 * what went live because it went live with it (`docs/decisions/updates-page.md`).
 *
 * **The repo and the site are public.** Blind packs (Catchphrase, Blankety
 * Blank, both Price packs) get a name and a count, never a sample, and nothing
 * internal goes in here: no player names, no costs, no behind-the-scenes work.
 */
export interface Update {
  /** ISO date, `YYYY-MM-DD`. Newest first in {@link UPDATES}. */
  date: string;
  lines: readonly string[];
}

export const UPDATES: readonly Update[] = [
  {
    date: '2026-12-18',
    lines: [
      'New for Christmas: the Full Fat Quiz of the Year 2026. 167 questions on the year we had, from January to mid-December, asked a month at a time in order, on a Christmas set. It is the first card in the lobby.',
      'Something gone wrong? There is a Report a problem button at the end of a round and under any error message. Add a line if you like. It sends the room and the screen you were on, not your name.',
    ],
  },
  {
    date: '2026-12-16',
    lines: [
      'Fresh questions in five rounds. Fine Art has 152 paintings, up from 49, with some properly hard ones at last. On the box has 534 stills, up from 445. Catchphrase has 323 puzzles, up from 284. Blankety Blank has 202, up from 148. Theme Tunes has 114, up from 109.',
    ],
  },
  {
    date: '2026-12-15',
    lines: [
      'Room codes are six characters now. The quizmaster can lock a room so nobody new can join.',
      'Once everyone has locked in, the answer comes straight up. No more watching the clock run down when the whole room is in. If anyone is still deciding, the clock runs as before.',
      'Somebody gone quiet? The quizmaster can tap their name twice to stop waiting for them. They keep their points, and can still answer if they come back.',
      'Long questions and long answers fit the screen. A wordy question sets itself smaller, everyone’s picks sit under an answer instead of squashing it, and picture rounds keep all four answers beside the picture without scrolling.',
      'Sleeves has gone, from the lobby and from Random Round. An album cover rarely gives away its title, so it was mostly a guess.',
      'Random Round has a new mix: On the box, Catchphrase, Name that Tune, Blankety Blank, Theme Tunes, Name the Artist, a General Knowledge question and a painting. More of the ones the office does best at, and no more prices.',
    ],
  },
  {
    date: '2026-11-27',
    lines: [
      'More Theme Tunes and more Catchphrase. Theme Tunes now has 109 themes, up from 65, and Catchphrase has 284 puzzles, up from 233.',
    ],
  },
  {
    date: '2026-11-26',
    lines: [
      'A question now arrives before its answers. You see the question, then two seconds later the answers land on everybody’s screen together. The clock waits for them, so ten seconds is still ten seconds to answer, and a tune starts with the answers.',
      'Less waiting between questions. The reveal says your place and how that question moved you, and the next question opens straight from it. The full table comes round every five questions, before you stake points, before a final and at the end.',
      'The lobby remembers how you ran your last round. One line above the packs says it, so a quizmaster can pick a pack and press Start, and everything that was under the packs is behind Change.',
    ],
  },
  {
    date: '2026-11-13',
    lines: [
      'The reveal holds still. Your points and your verdict now land where the clock was, instead of the whole question jumping up when the clock left, and the answers that were wrong stay readable.',
      'A question arrives in order: the picture, then the question, then the answers one at a time.',
    ],
  },
  {
    date: '2026-11-06',
    lines: [
      'A tie for a place in Share or Shaft now goes to whoever got more right, then whoever was faster, and the final says who tied and why. No more coin toss, unless they are level on those too.',
    ],
  },
  {
    date: '2026-11-05',
    lines: [
      'A shorter ending. With no final to play, the last answer goes straight to the podium. After Share or Shaft there is no second drum roll, and half-time is just the table and the second half.',
      'The lobby remembers the last round’s settings, so Share or Shaft picked for The Double really is played at the end. How it ends is now one choice: the last answer, stakes, or Share or Shaft.',
      'The title card between questions now says Question Two, not Round Two. A round is a whole game, and The Double has two halves.',
    ],
  },
  {
    date: '2026-11-02',
    lines: [
      'An answer you picked but never locked in now says “not locked” on the reveal, instead of looking like a ten-second answer. Tap your lectern twice, or press Enter, to lock it.',
    ],
  },
  {
    date: '2026-10-29',
    lines: [
      'Lock it in. Picking a lectern is free, and you can move it as much as you like. Press Enter, or tap the same lectern again, to lock it in. Your speed counts from the lock, and a locked answer is final. A pick you never lock locks itself just before the buzzer, but it ranks behind everyone who locked theirs.',
      'If the quiz is updated while your screen is open, it reloads itself once, so the round’s card and the season table still open.',
    ],
  },
  {
    date: '2026-10-27',
    lines: [
      'If your answer misses the cut-off, the screen says so straight away and keeps saying it on the standings. Your name doesn’t land on the lectern for an answer that didn’t count.',
      'At the end of the round, a question nobody got is called that. A question the quizmaster threw out doesn’t earn a rosette.',
      'The season table, and the end of a round, say who you’ve beaten most this season, and who you’ve lost to most.',
    ],
  },
  {
    date: '2026-10-26',
    lines: [
      'Played Against Mr Fries or The Double? At the end of the round, tell us Keep or Bin.',
    ],
  },
  {
    date: '2026-10-25',
    lines: [
      'The Double: two rounds that add up. The first half stops at half-time, the second half adds to it, and Share or Shaft, if it is on, is played for the whole total.',
      'A new music round, Theme Tunes: name the programme from its theme. 65 questions.',
      'A new round, Higher or Lower: one price you are given, one you are not. Does it cost more or less? 90 questions.',
    ],
  },
  {
    date: '2026-10-24',
    lines: [
      'A new squad to pick: Geekend.',
    ],
  },
  {
    date: '2026-10-23',
    lines: [
      'What’s new is in the lobby as well, so joining from a link doesn’t skip it.',
      'A new round or a new way to play it wears a New sticker for two weeks.',
      'Beat the Chaser shows its title card for a few seconds before the first question, then the question opens on the full clock.',
      'The Ladder says when a pack has run out of easy or hard questions, and which level it is using instead.',
    ],
  },
  {
    date: '2026-10-22',
    lines: [
      'The commentator’s lines stay on screen but aren’t read out any more, until it has a better voice.',
      'The drum roll before the winner, and while a final’s picks open, sounds like a drum now rather than a stutter.',
      'Play against Mr Fries: the whole office on one side, against the house, who gets each question right about as often as you do.',
      'The quiz commentates: a line at the reveal, the standings and the podium — a lone right answer, a new leader, a first win — read out from the quizmaster’s screen.',
      'A new show round, Survey Says: tell us what you think, then guess what most of the office said.',
      'Rounds land on the season table again. This morning’s two didn’t, which is what put a permissions warning over the podium.',
      'This page. Whenever the quiz changes, it says so here.',
      'Season table and What’s new sit beside Join a room, so a laptop shows them without scrolling.',
      'Press the sound check again to stop it.',
    ],
  },
  {
    date: '2026-10-21',
    lines: [
      'A new picture round, The Price is Right: 81 questions.',
      'The packs in the lobby sit on shelves, with the show rounds first.',
      'A Random Round never ends on an album sleeve or a price.',
      'Share or Shaft is played out at the reveal: a share brings the seats together, a shaft smashes the other one.',
      'The podium holds its winner back for a drum roll, standings show who went up and down, and a run of right answers gets called out.',
      'Each Share or Shaft seat shows that finalist’s record: how many finals, how often they shared, shafted and got shafted.',
      'Call it, on Catchphrase: type your answer before the options appear. A right call beats any tap; a wrong one scores nothing.',
    ],
  },
];

const SEEN_KEY = 'vibequiz.updatesSeen';

/** Whether there is an entry newer than the one this browser last opened. */
export function hasUnseen(updates: readonly Update[], seen: string | null): boolean {
  const latest = updates[0]?.date;
  if (!latest) return false;
  return seen === null || latest > seen;
}

export interface UpdatesNotice {
  unseen: boolean;
  /** First line of the newest entry, when this browser has not opened it. */
  teaser: string | null;
}

/**
 * What the lobby says before anyone opens the page.
 *
 * The same gate as the dot: "last played" here means "last time this browser
 * opened What's new". There is no record of the last round this device sat in.
 */
export function updatesNotice(updates: readonly Update[], seen: string | null): UpdatesNotice {
  const unseen = hasUnseen(updates, seen);
  const line = updates[0]?.lines[0];
  return { unseen, teaser: unseen && line ? line : null };
}

export function updatesSeen(): string | null {
  try {
    return window.localStorage.getItem(SEEN_KEY);
  } catch {
    // Private windows throw on access. The dot then shows every visit, which
    // is the harmless way round.
    return null;
  }
}

export function markUpdatesSeen(updates: readonly Update[]): void {
  const latest = updates[0]?.date;
  if (!latest) return;
  try {
    window.localStorage.setItem(SEEN_KEY, latest);
  } catch {
    // Nothing to keep: the page has already been read.
  }
}
