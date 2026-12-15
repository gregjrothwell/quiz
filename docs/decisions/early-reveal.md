# The early reveal — everyone in, answer up

> **Owner: Greg Rothwell. Last updated: 15 December 2026. Budget: 250 lines.**

**Status: built 15 December 2026, not live.** Greg, that morning: "Once all players have locked in an
answer — the reveal should happen straight after without the clock continuing to count down."

## Why it needed the rules

The answer is in the vault, and the vault's rule refused every reveal until the server had seen the
window pass (`windowClosed()` in `firestore.rules`). [`vault.md`](vault.md) called this "the real
price" of the vault: nobody, the quizmaster included, could cut a question short. So the client alone
could not do this; the rule had to learn a second way to open.

## What was measured first

60 kept rounds to 15 Dec (`.cache/early-reveal/measure.ts`, Admin SDK, numbers only):

| | |
|---|---|
| Questions where every seat had locked before the buzzer | 709 of 814 (**87%**) |
| Time those questions would have saved | median **2.8s**, mean 3.3s, 39 minutes in all |
| Rounds with a seat that never answered once | 7 of 60 |

The saving is measured from the last lock to the buzzer, so an auto-lock (stamped at the full
window, [`lock-in.md`](lock-in.md)) counts as no saving, though it lands 2s early.

## How it works

1. A player's answer write is unchanged. Once it lands, the same tap writes
   `rooms/{code}/locks/{questionId}` = `{ <uid>: <the room's openedAt> }` (merge, `writeLock` in
   `src/lib/locks.ts`). Best-effort, like the lamp: if it fails, the room waits for the clock.
2. The rule on `locks` accepts only the writer's own field, only with the `openedAt` of the
   question in play, and only once the writer's answer doc is for this index and its server `at` is
   after `openedAt`. So a lock means an answer.
3. The reveal rule is now `windowClosed() || everyoneLocked()`. `everyoneLocked()`: phase is
   `question`, the locks doc has a key for every seat in `players`, and **every** value in it is this
   `openedAt` (`values().toSet().hasOnly([openedAt])`). A stale stamp from an earlier opening of the
   same question id (another round, a re-open) refuses rather than allows.
4. The host listens to that one doc (`useRoom`, `scripts/nodeHost.ts`), server snapshots only, and
   `everyoneLockedIn` in `src/host/due.ts` makes the same test plus "every seat's answer is in my
   hands". When it holds, `revealDue` asks at once: no gate wait, no in-flight hold.

Nothing new is secret: who has locked is what the lamps already show. One extra write per answer,
one rule read per reveal, one host-only listener. No fan-out to the room.

## Who keeps the room on the clock

- **A seat that never answers**, until the quizmaster boots it (below). `players` is everyone
  seated; a player who closed the tab stays seated in-round (`reapAbsent` is lobby only). 7 of 60
  rounds had one. Rules cannot read RTDB presence, so they cannot tell absent from thinking.
- **A mid-question joiner** until they answer.
- **Survey Says** reveals without the vault and is unaffected either way.

## The boot — Greg, 15 Dec 2026: "Let quiz master boot them"

On the quizmaster's screen a name still waited on is a button (`AnswerLamps`): one tap asks
"Boot Bea?", a second within four seconds boots. A booted name is struck through for everyone and
taps back in on the quizmaster's.

**Built as a bench, not a removal.** Deleting `players.{uid}` would have dropped that player's
points so far from the season (`recordGame` reads `players`: the 6SVG failure in `useRoom`'s
rejoin note), and an open tab puts itself straight back. So a boot is `benched.{uid}: true` on the
room, one field path, host-only (`selfWrite` keeps members off it; `benchedOk()` bounds it to
`true` values and `maxPlayers()` keys), cleared by `start` and `reset`. The reveal rule takes the
union of the locks' keys and `benched`'s; `everyoneLockedIn` skips booted seats. The player keeps
their seat and points and can still answer; the room just stops waiting for them.

**Worst case:** a host boots everyone else and reveals on their own lock. They have already locked,
so they gain nothing; the question is spoilt for the room, loudly — the class of thing a host can
already do.

## What it does to the vault's threat model

- **In the room:** no device can learn the answer before every seat has committed. A crafted client
  could still rewrite its answer after the reveal doc appears and before the host's fold, exactly as
  it could after the clock (lock-in finality is client-side, [`lock-in.md`](lock-in.md)). Not worse.
- **The decoy room** ([`vault.md`](vault.md#what-it-does-not-stop)): a one-seat room of your own can
  now open in about a second instead of five. That hole was already accepted, and a decoy pre-warmed
  during the lobby already had the round before question one. Written down, not fixed.
- **A host** could empty `players` to open the vault. The host can already rewrite scores and the
  phase; this is the same class, and loud.

## Deploy order

Backwards-compatible both ways, as [`answer-window.md`](answer-window.md#publish-the-rules-first-then-deploy)
requires: the old bundle writes no locks, so the new rules leave it on the clock; a new bundle
against the old rules has every lock refused (swallowed), so it stays on the clock. CI publishes the
rules on `master` before the site.

## Evidence (15 Dec 2026)

| Check | Result |
|---|---|
| `src/host/due.test.ts`, early path and `everyoneLockedIn` | pass; with the early path disabled, the two reveal cases fail |
| `e2e/early-reveal-rules.spec.ts` on the **old** rules | allow **fails** (as it must); the lock denies pass only because every lock write was refused |
| same spec on the new rules, with `host-authority-rules.spec.ts` and `lobby-vote-rules.spec.ts` | **25/25**, the locks delete case included |
| `e2e/early-reveal.spec.ts`, two browsers, 20s window | both locked: revealed **2.4s** after open; one seat out: **22.3s** (the clock) |
| `scripts/check-rules.ts` | four new checks (three deny, one allow); runs against live only after the merge |

Emulator runs used the 8085 workaround (`port-8080-blocks-local-e2e`). The emulator logs
"Transaction lock timeout" on the vault's four parallel candidates; master's own CI (27 Nov, shard 3)
logs the same, so it is pre-existing.

**15 Dec, the boot:** emulator rules 29/29; on the previous rules the boot's allow case **fails**
and so does "a boot is `true` and nothing else"; gallery scene "Question · the quizmaster boots a
silent seat"; `check-rules` gains a member-denied and a host-allowed check.

**Owed after go-live:** `npm run check-rules` (both directions, live); then the first office round in
`read-games` — the `reveal` column's gate time should drop to about the last lock on most questions.
