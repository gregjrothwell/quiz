# Closing the room — phase 1's rules release

> **Owner: Greg Rothwell. Last updated: 15 December 2026. Budget: 250 lines.**

**Status: LIVE, 15 December 2026** (#230, merge `7539348`, rules published by CI 20:09:56Z,
gh-pages `cf54008`, live `index-CsTXakzL`, byte-identical to master's build), on Greg's go-live. Four parts, one rules release, because three
of them edit `firestore.rules`: PROJ-201 (W3's contract half), PROJ-235 (six-character
codes), PROJ-236 (the quizmaster's lock), PROJ-237 (Beat the Chaser and The Double on
the game record). Phase 1 of [`public-launch.md`](public-launch.md), under D13, D22 and D39.

The story, ACs A1–D4 and nine calls went to Greg on one page, "Quiz: closing the room",
https://claude.ai/artifact/7VekiSKCRaAV2ZpUExfdS9. **He took all nine as recommended**
(15 Dec, evening).

## The story

> As the quizmaster of a room of strangers, I want a code nobody can guess, a way to stop
> new people joining once my group is in, and a room only my device can drive, so that a
> stranger cannot wander in, take over or spoil the round. And as the person deciding on
> 1 March whether Beat the Chaser and The Double stay (D13), I want every round of each on
> the record.

For the office: codes get two characters longer, and nothing else changes unless a
quizmaster presses Lock.

## The finding the ticket missed

`check-rules`' own live room, `rules-check-live`, was made before W3 with no `hostUid`, and
every run took it over under the any-member rule PROJ-201 deletes. Contracting first would
have failed most live checks for the wrong reason, deny cases included, which is the false
green [`postmortem-the-pin-that-refused-the-reveal.md`](postmortem-the-pin-that-refused-the-reveal.md)
warns about. So `check-rules` moved first, in its own commit (`276fba6`): a fresh hosted room
per run, expiring in an hour, and **177 PASS, 0 FAIL against the live rules before any rule
changed**. `rules-check-live` stays, reserved in `prune-rooms`, as the contract's live deny case.

Live count before building (Admin SDK, read only, 15 Dec): 122 rooms, 31 with no `hostUid`,
the newest made 15 Oct 14:27 UTC (before W3 went live that evening); only `rules-check-live`
unexpired. 33 live rooms, all four-character codes.

## Greg's calls, 15 December 2026

| # | Call | Decided |
|---|---|---|
| 1 | Story and ACs A1–D4 | Approved; they replace PROJ-201's 25 Nov draft |
| 2 | Where `check-rules` runs | A fresh hosted room per run, expiring in an hour; `prune-rooms` clears it |
| 3 | Four-character codes | Accepted for joining for 30 days (by 14 Jan 2027), then removed in a later phase 1 PR |
| 4 | How a code is shown | Two groups of three (`KX7 M4P`), typed without the gap |
| 5 | When the lock works | Any time, lobby included; nobody is reaped from a locked room |
| 6 | Lock and Another round | Stays as the quizmaster left it |
| 7 | A locked-out player | "This room is locked. Ask the quizmaster to unlock it." No knock |
| 8 | What's new | "Room codes are six characters now. The quizmaster can lock a room so nobody new can join." |
| 9 | Shipping | One PR |

## What was built

| Part | Where |
|---|---|
| A · create needs `hostUid == auth.uid`; update needs `hosted()`; `mayReadAll`, `mayReveal`, locks delete: host only | `firestore.rules` |
| A · `check-rules` on a per-run hosted room; two live contract denies on `rules-check-live` and a bare create | `scripts/check-rules.ts` (`buildClosingChecks`), `scripts/prune-rooms.ts` |
| B · `ROOM_CODE_LENGTH` 6, `LEGACY_ROOM_CODE_LENGTH` 4 still valid, `roomCodeGroups` | `src/engine/roomCode.ts` |
| B · the code in two groups; the join box takes a pasted `KX7 M4P` | `src/screens/Lobby.tsx`, `Landing.tsx`, `global.css` |
| C · `locked` on the room (omitted while open, deleted on unlock); `lockedOk` shape; `notLockedOut`: while locked, only members write | `src/engine/state.ts`, `src/lib/roomDoc.ts`, `firestore.rules` |
| C · `lockRoom` (one field, like a boot); the join says why it was refused; the switch for the quizmaster in every phase | `src/lib/useRoom.ts`, `src/components/RoomLock.tsx`, `src/App.tsx` |
| C · no reaping while locked | `src/engine/presence.ts`, `src/host/due.ts` |
| D · `chaserEnabled` and `doubleEnabled` (only `true`, optional) on the record; Mr Fries's pick per question | `src/engine/gameRecord.ts`, `gameOk` in `firestore.rules` |
| D · `read-games` flags `double` / `double, round two` and "The office 7 – 5 Mr Fries" | `scripts/game-report.ts` |

**Why a locked room refuses non-members rather than "a new key in `players`":** a writer who
is not a member can only be writing themselves in, so the two are the same, and `isMember()`
is already in the update rule. A seated player stays a member through a reload, since the
reaper leaves a locked room alone and only Leave removes a seat.

## Proof

| AC | Evidence | State |
|---|---|---|
| A4 | `check-rules` on a hosted room, live, today's rules: 177 PASS, 0 FAIL | done |
| A1–A2 | `e2e/host-authority-rules.spec.ts` "PROJ-201": create with no host or somebody else's refused, own allowed; a hostless room readable, and member write, join, list, reveal, lock clear all refused | emulator |
| A3 | the rest of that file, plus `early-reveal-rules` and `lobby-vote-rules`: every hosted path | emulator, 31/31 |
| C1–C4, C6 | "PROJ-236" in the same file; `e2e/room-lock.spec.ts` in browsers: stranger told why, reload keeps the seat, a round plays to the finish locked, unlock lets the stranger in | emulator |
| C5 | `presence.test.ts`: a locked lobby reaps nobody | unit |
| B1–B3 | `roomCode.test.ts`: six made, four and six accepted, five and seven refused, a typed gap dropped, links, groups | unit |
| D1–D4 | `gameRecord.test.ts`, `game-report.test.ts`; "PROJ-237" through `foldGameRecord` + `keepGameRecord` in the emulator; `beat-the-chaser.spec.ts` reads the kept record after a real round | unit, emulator |
| live | After the publish: `check-rules` **185/0** (every flip now passes); `rank-harness` green in six-character room NRG69U and `sync-harness 10` 10/10 (B4). `host-room` **not run**: it needs a browser joiner, and App Check refuses this machine's automated browsers. The first office round (`read-errors`, `read-games`) is the browser check | live 15 Dec; **office round to come** |

**Before and after, emulator.** Against master's rules the three new rules tests fail, and
nothing else does: create with no host is allowed; a lock that is not a bool is accepted
(the first divergence in that test, so the stranger case is not reached there); a Chaser
record is refused for its new keys. Against this branch's rules all 31 rules tests pass.
**The stranger-into-a-locked-room deny is isolated live**: `check-rules` runs it as its own
check, so before the publish it fails on its own.

**Live, before the publish** (15 Dec, today's rules, the new cases in): `check-rules` 181 PASS,
4 FAIL, and the four are the expected flips: the Chaser record allow, both contract denies,
and the stranger-into-a-locked-room deny. A first run showed a fifth, the lock's allow case,
failing only because the wrongly allowed stranger was still seated; that case now clears any
leftover seat first. The deny "chaserEnabled written false" passes on today's rules for the
wrong reason (an unknown key), and only means something once the rule exists. Each run before
the publish leaves a `rules-check-n-*` room already expired, which `prune-rooms` clears.

**PR CI caught one more hostless room** (shard 2): `slop-cannon.spec.ts` B4 built its room as
`{ ...base, ...toPersisted(loaded) }`, so `toPersisted`'s null `hostUid` overwrote the host. The
contract refused it, correctly; the test now puts `hostUid` after the spread (`f91d5e7`). The
local run had not included that spec. A grep for the spread-last pattern found no other.

**A and C only tighten**, so no allow case can fail before them: every allow for those two
passes before and after, through the client's own path. D's allow is the one that flips.

## Not covered

- **Anyone with a code can still read the room**: names, scores, questions. The lock stops
  joining, not reading; the code's length is the guard on reading.
- A tab open since before the release cannot type six characters until it reloads; a room it
  creates gets four (accepted). A tab from before 15 Oct is refused outright.
- A player missing from a locked room (only possible after Leave) makes the rejoin effect read
  the room on each update and stop at the lock, with no write. Rare; noted, not fixed.
- Nothing locks a room automatically.
- `games/`, `asked` and `questionVotes` are still writable by anyone signed in: phase 2.
- How fast App Check lets a script guess codes is not measured.
