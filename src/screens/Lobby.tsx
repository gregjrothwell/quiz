import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { NewSticker } from '../components/NewSticker';
import { QrCode } from '../components/QrCode';
import { RoomLink } from '../components/RoomLink';
import { SoundCheck } from '../components/SoundCheck';
import { TmdbNotice } from '../components/TmdbCredit';
import { WhatsNewButton } from '../components/WhatsNewButton';
import { joinLink, roomCodeGroups } from '../engine/roomCode';
import type { Shot } from '../engine/cannon';
import {
  availableFor,
  LEVEL_TITLE,
  planRound,
  ROUND_LENGTHS,
  roundLine,
  startingSettings,
  type RoundPlan,
  type RoundSettings,
} from '../engine/houseRound';
import {
  leadingPacks,
  nextVote,
  tallyPackVotes,
  tapsLeft,
  type PackTally,
} from '../engine/packVote';
import { STEAL_SHARE } from '../engine/scoring';
import { resolveHost } from '../engine/host';
import { SQUADS } from '../engine/squad';
import { rememberSquad, rememberedSquad } from '../lib/rememberedSquad';
import { play, useSound } from '../lib/sound';
import { updatesNotice, updatesSeen, UPDATES, type UpdatesNotice } from '../lib/updates';
import { DURATION_CHOICES, LEVELS, type Level, type RoomState } from '../engine/state';
import { isNewMode, isNewRound, todayIso, type LobbyMode } from '../questions/newRounds';
import { FEATURED_PACK, shelvePacks } from '../questions/shelves';
import { fixedDurationFor, isFestivePack, packNeedsSound, type PackId, type PackSummary } from '../questions/types';

/**
 * The modes with a button behind Change on every pack, so a new one can be
 * announced beside it. The jigsaw's button is Fine Art's alone.
 */
const MODES_BEHIND_CHANGE: readonly LobbyMode[] = ['ladder', 'stakes', 'standoff', 'double', 'steal', 'chaser'];

/**
 * Below this multiple of the round length a level's pool is thin enough that
 * consecutive rounds draw largely the same questions; at exactly one multiple
 * it is the entire bucket, reshuffled, every time. The picker already refuses a
 * level a pack cannot fill at all — this is the gap between "just enough" and
 * "enough", which plain "15 available" against a round of 15 reads as.
 */
const THIN_SUPPLY_MULTIPLE = 3;

/**
 * Why the window is worth choosing rather than fixing: the vault cannot open
 * before it closes, so a round everybody answers in five seconds still costs the
 * full window on every question.
 */
// Named as a ladder up from the default rather than around a middle, because
// ten is now both the default and the shortest — the picker only ever buys a
// round more time. Deliberately avoids "Standard", which is the level picker's
// middle option and sits directly above this one: two adjacent tiles reading
// the same word, lit differently, is a way to pick the wrong thing.
const DURATION_META: Record<number, { title: string; blurb: string }> = {
  10: { title: 'Brisk', blurb: 'The house pace' },
  15: { title: 'Steady', blurb: 'A beat to think' },
  20: { title: 'Generous', blurb: 'For a harder set' },
};

/** Under each level's title, which is `LEVEL_TITLE` so the line uses the same name. */
const LEVEL_BLURB: Record<Level, string> = {
  mixed: 'Whatever the pack deals',
  easy: 'Warm-up questions',
  medium: 'The house level',
  hard: 'For the specialists',
  ramp: 'Builds across the round',
};

interface LobbyProps {
  room: RoomState;
  youUid: string | null;
  isQuizmaster: boolean;
  packs: PackSummary[];
  busy: boolean;
  /**
   * Whether a link put this device in the room without asking anything.
   *
   * The landing screen carries a line reading "change it if you aren't Greg",
   * and it is there for the borrowed laptop — where the remembered name belongs
   * to whoever played on it last. Somebody who came straight in never saw it, so
   * the check has to happen here instead.
   */
  autoJoined?: boolean;
  /** Only shown, and only alongside {@link autoJoined}. */
  squad?: string;
  /**
   * Whether this room has played a round. Its last one then beats this device's
   * memory for everything the room carries (docs/decisions/house-round.md).
   */
  played?: boolean;
  /** How this device ran its last round, in any room. Null on a brand-new device. */
  remembered?: RoundSettings | null;
  /**
   * Writes the pick onto this device's room entry. Storage is remembered here;
   * the room write is the caller's, because only `useRoom` can touch the seat.
   */
  onPickSquad?: (squad: string) => void;
  /** This player's lobby vote, or null to take it back. Not offered to the quizmaster. */
  onVote?: (packId: PackId | null) => void;
  /** The quizmaster highlighting a pack, so the room can see it. */
  onBrowse?: (packId: PackId) => void;
  /**
   * `plan` is what will be played, and the line above the packs is made from it.
   * `settings` is what was picked, which is what the device remembers.
   */
  onStart: (packId: PackId, plan: RoundPlan, settings: RoundSettings) => void;
  /**
   * The Slop Cannon's shots this device may offer: registered, and not pulled
   * by the kill switch (docs/decisions/slop-cannon.md, B2). Empty, the section
   * does not render — which is every lobby while the cannon is dark (B6).
   */
  shots?: readonly Shot[];
  onLeave: () => void;
  /** Opens What's new. The room stays put — App only flips a flag. */
  onUpdates?: () => void;
  /**
   * Gallery and tests. Absent, this browser is read once: opening the page
   * and coming back remounts the lobby, which is when the dot clears.
   */
  notice?: UpdatesNotice;
  /** Office date, `YYYY-MM-DD`. Defaults to today in London. */
  today?: string;
}

export function Lobby({
  room,
  youUid,
  isQuizmaster,
  packs,
  busy,
  autoJoined = false,
  squad = '',
  played = false,
  remembered = null,
  onPickSquad,
  onVote,
  onBrowse,
  onStart,
  shots = [],
  onLeave,
  onUpdates,
  notice,
  today = todayIso(),
}: LobbyProps) {
  const [fromBrowser] = useState(() => updatesNotice(UPDATES, updatesSeen()));
  const updates = notice ?? fromBrowser;
  const [packId, setPackId] = useState<PackId | null>(null);
  /*
    Every setting starts from the room's last round, for the second half and for
    Another round, and from this device's last round in a new room
    (`startingSettings`). This component is remounted each time, so they used to
    reset, and untouched they then overwrote the room at Start: Share or Shaft
    picked with The Double was promised for the end and silently never played.
    docs/decisions/round-end.md, docs/decisions/house-round.md.

    Not the pack (the vote is about the next one) and not The Double (Another round
    after one is an ordinary round; morning-double.md, rule 10).

    How it ends is one picker. Across 75 real rounds: stakes 32, a final 26, neither
    17, both together never (read live, 5 Nov 2026). Stakes and Share or Shaft are
    both opt-in, for the reason the answer window is a choice: a good round can be
    lost on one question, or on a conversation, and the answer is that the room
    agreed to it before the round started. Fixed for the round once the show starts.
    See docs/decisions/share-or-shaft.md.

    The steal is opt-in too, but it is a different kind of choice: it runs on every
    question rather than the last, so it changes the whole round's shape rather than
    adding a moment to the end of it.

    The chaser is Beat the Chaser: the room against Mr Fries. Not on Survey Says (v1).
  */
  const [settings, setSettings] = useState<RoundSettings>(() => startingSettings(room, played, remembered));
  const { count, steal, chaser } = settings;
  const pick = (change: Partial<RoundSettings>) => setSettings((now) => ({ ...now, ...change }));
  // The pickers, behind Change. Shut in every lobby: the line is what says the round.
  const [changing, setChanging] = useState(false);
  const houseId = useId();
  /*
    The Double (docs/decisions/morning-double.md): a choice for round one,
    locked on for round two, which is a double whatever is chosen here.
  */
  const roundTwo = room.double !== null;
  const [doubleChoice, setDoubleChoice] = useState(false);
  const double = roundTwo || doubleChoice;
  const [jigsaw, setJigsaw] = useState(false);
  // The Slop Cannon: each shot unloaded until the quizmaster loads it (B2).
  const [loaded, setLoaded] = useState<ReadonlySet<string>>(() => new Set());
  /*
    The way out for somebody who never got asked.

    Auto-join takes a player from a link straight into the room, which skips the
    landing screen — the only place a squad could be chosen. `App.tsx` says of
    that path that "the lobby can offer a way out without this needing to know
    about it", and until now the lobby did not. A player who joined by link with
    nothing remembered had no way to pick a side at all: `SquadPanel` lives on
    the season board and only renders for somebody who already has a row there,
    which a first-timer does not.

    Seeded from the same store the banking reads, so it shows what would actually
    be recorded rather than an empty control next to a squad they already have.
  */
  const [pickedSquad, setPickedSquad] = useState<string>(squad || rememberedSquad());
  /*
    Taps on the vote in this lobby, counted here as well as on the room. The
    room's count is what survives a reload; this one counts a tap the moment it
    lands, before the room's copy comes back. docs/decisions/lobby-vote.md.
  */
  const [tapsHere, setTapsHere] = useState(0);
  const { muted, toggle } = useSound();

  const youName = youUid ? room.players[youUid]?.name : undefined;
  const quizmasterUid = resolveHost(room);
  const quizmasterName = quizmasterUid ? room.players[quizmasterUid]?.name : undefined;
  const playerEntries = Object.entries(room.players).sort(
    ([, a], [, b]) => a.joinedAt - b.joinedAt,
  );

  /*
    Somebody walked in: a soft two-note ping, on the quizmaster's device only.
    Every screen in the room on a call playing it at once would be ten pings
    down the line for one arrival, and the person who wants to know the room
    is filling up is the one about to press start. Everyone else sees the
    plate drop in.

    Counted from what this lobby has already shown, so opening it on a full
    room is not an arrival, and somebody leaving is not one either.
  */
  const roomSize = playerEntries.length;
  const shownSizeRef = useRef(roomSize);
  useEffect(() => {
    if (isQuizmaster && roomSize > shownSizeRef.current) play('join');
    shownSizeRef.current = roomSize;
  }, [roomSize, isQuizmaster]);

  /*
    The card that was pressed stays under the pointer. The pickers are above the
    packs, and a pack can change their height: with them open, Survey Says takes
    out four and the cards jumped 516px up a laptop (Chrome, 25 Nov 2026), which
    put a different pack under the next click. Before the paint, so it is not seen.
  */
  const pressedRef = useRef<{ card: HTMLElement; top: number } | null>(null);
  useLayoutEffect(() => {
    const pressed = pressedRef.current;
    pressedRef.current = null;
    if (!pressed) return;
    const moved = pressed.card.getBoundingClientRect().top - pressed.top;
    if (moved !== 0) window.scrollBy({ top: moved, behavior: 'instant' });
  }, [packId]);

  const selected = packs.find((pack) => pack.id === packId);
  // Survey Says deals its own ten and plays without stakes or steals (v1).
  const survey = packId === 'survey';
  const lockedDuration = packId === null ? null : fixedDurationFor(packId);
  /*
    The round Start sends, and the only thing the line is made from. Only what is
    still on offer is in it: a shot pulled since it was loaded is not fired.
  */
  const plan = planRound(settings, {
    pack: selected ?? null,
    jigsaw,
    double,
    shots: shots.filter((shot) => loaded.has(shot.id)),
  });
  const { wagerEnabled: wager, standoffEnabled: standoff } = plan;
  const link = joinLink(window.location.origin, import.meta.env.BASE_URL, room.code);
  const tally = tallyPackVotes(room.packVotes, room.players);
  const leading = leadingPacks(tally);
  const yourVote = youUid ? room.packVotes[youUid] : undefined;
  const voteTaps = Math.max(tapsHere, youUid ? (room.voteTaps[youUid] ?? 0) : 0);
  const votesLeft = tapsLeft(voteTaps);

  /*
    Squad and sound: a player's own, and set once. Above the vote for a player, as
    they always were. Under the packs for the quizmaster, whose packs follow the
    room (PROJ-183).
  */
  const yourSetUp = (
    <>
      <label className="field">
        <span className="field__label">Your squad — for the live board</span>
        <select
          className="input"
          value={pickedSquad}
          onChange={(event) => {
            const next = event.target.value;
            setPickedSquad(next);
            rememberSquad(next);
            onPickSquad?.(next);
          }}
        >
          <option value="">Not saying</option>
          {SQUADS.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>

      {/*
        A muted player cannot hear a melody or an iTunes preview at all. The
        preference lives in localStorage and the AudioContext needs a gesture,
        so this is the place that can actually fix both — a click on this
        button unmutes and unlocks. Start is blocked while a sound pack is
        selected and sound is still off.
      */}
      {muted ? (
        <div className="stack">
          <p className="muted hint">
            Sound is off. Name that Tune, Theme Tunes, Name the Artist and Classical are
            silent unless you turn it on, and Random Round deals all three.
          </p>
          <div className="btn-row">
            <button type="button" className="btn" onClick={toggle}>
              Turn sound on
            </button>
          </div>
        </div>
      ) : null}

      {/*
        For every player, whatever gets picked: nobody but the quizmaster
        can see the pack until the round starts. See
        docs/decisions/sound-check.md.
      */}
      <SoundCheck />
    </>
  );

  return (
    <>
      <header className="row row--between">
        <div className="entry">
          <div>
            <p className="eyebrow">Room code</p>
            {/* Two groups of three, for reading aloud (PROJ-235); typed without the gap. */}
            <div className="roomcode" aria-label={`Room code ${room.code}`}>
              {roomCodeGroups(room.code).map((group, groupIndex) => (
                <span className="roomcode__group" key={`${group}-${groupIndex}`} aria-hidden="true">
                  {[...group].map((character, position) => (
                    <span className="roomcode__char" key={`${character}-${position}`}>
                      {character}
                    </span>
                  ))}
                </span>
              ))}
            </div>
          </div>

          {/*
            The same link the copy button hands out, for a second device that
            isn't in the chat — someone playing on their phone while the call is
            on their laptop. It stays because it costs nothing, but it is the
            third-choice route now, behind the link and the spoken code.
          */}
          <div className="entry__qr">
            <QrCode value={link} label={`Join room ${room.code}`} />
            <p className="entry__hint">Or point a phone at this</p>
          </div>
        </div>

        <div className="btn-row">
          <WhatsNewButton unseen={updates.unseen} onClick={() => onUpdates?.()} small />
          <button type="button" className="btn btn--ghost" onClick={onLeave}>
            Leave
          </button>
        </div>
      </header>

      <RoomLink link={link} />

      {roundTwo ? (
        <p className="double-note">
          The second half of The Double. Scores start again for the half, and the boards add it
          to the first.
        </p>
      ) : null}

      {updates.teaser ? (
        <button type="button" className="updates-teaser" onClick={() => onUpdates?.()}>
          <span className="updates-teaser__kicker">New since you last played.</span>{' '}
          <span className="updates-teaser__line">{updates.teaser}</span>
        </button>
      ) : null}

      <section className="stack">
        <p className="eyebrow">In the room · {playerEntries.length}</p>
        <ul className="plates">
          {playerEntries.map(([uid, player]) => (
            <li className={uid === quizmasterUid ? 'plate plate--host' : 'plate'} key={uid}>
              <span className="plate__name">{player.name}</span>
              {uid === quizmasterUid ? <span className="plate__role">quizmaster</span> : null}
              {uid === youUid ? <span className="plate__role">you</span> : null}
            </li>
          ))}
        </ul>

        {/*
          Only for somebody a link brought in. For anybody else it is noise —
          they typed the name themselves a moment ago, and the landing screen
          already asked them about it.

          The squad is named as well as the name, because it is the other thing
          that goes wrong silently: it is read off this browser at the whistle,
          not chosen here, so an inherited one banks a stranger's week without
          ever appearing on screen.
        */}
        {autoJoined && youName ? (
          <div className="stack">
            <p className="muted hint">
              The link brought you straight in as <strong>{youName}</strong>
              {pickedSquad ? <>, playing for {pickedSquad}</> : null}.
            </p>
            <div className="btn-row">
              <button type="button" className="btn btn--ghost" onClick={onLeave}>
                Not you? Start again
              </button>
            </div>
          </div>
        ) : null}

        {isQuizmaster ? null : yourSetUp}
      </section>

      {isQuizmaster ? (
        <section className="stack stack--loose">
          <div className="stack">
            <div className="house" role="group" aria-labelledby={`${houseId}-label`}>
              <p className="house__head">
                <span className="eyebrow" id={`${houseId}-label`}>
                  This round
                </span>
                {MODES_BEHIND_CHANGE.some((mode) => isNewMode(mode, today)) ? <NewSticker /> : null}
              </p>
              {/*
                Every setting that is on, in the words of the round Start will
                send. Polite, because choosing a pack can change it: Survey Says
                takes no stakes, and the picker that would show that is shut.
              */}
              <p className="house__line" id={`${houseId}-line`} aria-live="polite">
                {/* A hard space before the dot, so no row of a phone's line begins with one. */}
                {roundLine(packId, plan, shots).join('\u00a0· ')}
              </p>
              <button
                type="button"
                className="btn btn--ghost btn--small house__change"
                aria-expanded={changing}
                aria-controls={`${houseId}-pickers`}
                aria-describedby={`${houseId}-line`}
                onClick={() => setChanging((now) => !now)}
              >
                Change
              </button>
            </div>

            <div id={`${houseId}-pickers`} hidden={!changing}>
              <div className="stack stack--loose house__pickers">
                {survey ? null : (
                  <>
                  <div className="stack">
                    <p className="eyebrow">Set the level</p>
                    <div className="picker">
                      {LEVELS.map((option) => {
                        const supply = selected ? availableFor(selected, option, jigsaw) : null;
                        return (
                          <button
                            type="button"
                            key={option}
                            className="pick"
                            aria-pressed={option === plan.level}
                            disabled={supply === 0}
                            onClick={() => pick({ level: option })}
                          >
                            {option === 'ramp' ? modeSticker('ladder', today) : null}
                            <b>{LEVEL_TITLE[option]}</b>
                            <span>{LEVEL_BLURB[option]}</span>
                            {supply === null ? null : (
                              <i>
                                {supply < count
                                  ? `${supply} — short of ${count}`
                                  : supply < count * THIN_SUPPLY_MULTIPLE
                                    ? `${supply} — expect repeats`
                                    : `${supply.toLocaleString('en-GB')} available`}
                              </i>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  </>
                )}

                <div className="stack">
                  <p className="eyebrow">Time to answer</p>
                  <div className="picker">
                    {DURATION_CHOICES.map((option) => {
                      const meta = DURATION_META[option];
                      return (
                        <button
                          type="button"
                          key={option}
                          className="pick"
                          aria-pressed={option === plan.durationSecs}
                          disabled={lockedDuration !== null && option !== lockedDuration}
                          onClick={() => pick({ durationSecs: option })}
                        >
                          <b>{meta?.title ?? `${option}s`}</b>
                          <span>{meta?.blurb}</span>
                          <i>{option} seconds</i>
                        </button>
                      );
                    })}
                  </div>
                  {/*
                    Worth saying, because it surprises people who have played Polly:
                    the quizmaster cannot cut a question short. The answer is not on
                    any device until the window has closed, or until everyone has
                    locked in (15 Dec 2026). See docs/decisions/answer-window.md and
                    docs/decisions/early-reveal.md.
                  */}
                  <p className="muted hint">
                    {lockedDuration !== null
                      ? `${selected?.title ?? 'This pack'} always runs at ${lockedDuration} seconds — any longer and the clips start singing their own titles. `
                      : null}
                    Each question runs {plan.durationSecs} seconds, or until everyone has locked in — the
                    answer is locked away until then, so the quizmaster can&rsquo;t reveal it early.
                  </p>
                </div>

                {survey ? (
                  <p className="muted hint">
                    Survey Says is always ten questions: five about the room, then the same five
                    again — what did most of you say? No stakes and no steals on this one.
                  </p>
                ) : (
                  <>
                  <div className="stack">
                    <p className="eyebrow">Questions this round</p>
                    <div className="btn-row">
                      {ROUND_LENGTHS.map((option) => (
                        <button
                          type="button"
                          key={option}
                          className={option === count ? 'btn' : 'btn btn--ghost'}
                          onClick={() => pick({ count: option })}
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                    {selected && plan.count < count ? (
                      <p className="muted hint">
                        {selected.title} has {plan.count} at this level, so the round will be{' '}
                        {plan.count}.
                      </p>
                    ) : null}
                  </div>

                  </>
                )}

                <div className="stack">
                  <p className="eyebrow">How it ends</p>
                  <div className="picker">
                    <button
                      type="button"
                      className="pick"
                      aria-pressed={!wager && !standoff}
                      onClick={() => pick({ ending: 'top' })}
                    >
                      <b>On the last answer</b>
                      <span>Top of the board wins</span>
                    </button>
                    <button
                      type="button"
                      className="pick"
                      aria-pressed={wager}
                      disabled={survey}
                      onClick={() => pick({ ending: 'stakes' })}
                    >
                      {modeSticker('stakes', today)}
                      <b>Played for stakes</b>
                      <span>Bet your points on the last one</span>
                    </button>
                    <button
                      type="button"
                      className="pick"
                      aria-pressed={standoff}
                      onClick={() => pick({ ending: 'standoff' })}
                    >
                      {modeSticker('standoff', today)}
                      <b>Share or Shaft</b>
                      <span>The top two play for everything</span>
                    </button>
                  </div>
                  {wager ? (
                    <p className="muted hint">
                      Everyone picks how much of their own score to stake before they answer. Get it
                      right and you win it; get it wrong and you lose it. A player on nothing who
                      stakes still puts 500 on the line.
                      {double ? ' In The Double, the last question of each half is played this way.' : ''}
                    </p>
                  ) : null}
                  {standoff ? (
                    <p className="muted hint">
                      After the last question the top two put both their scores in one pot, talk it
                      over, then pick in secret. Both share: half each. One shafts: they take the lot.
                      Both shaft: both lose it all, and whoever is third wins. It counts for the season.
                    </p>
                  ) : null}
                </div>

                <div className="stack">
                  <p className="eyebrow">How long</p>
                  <div className="picker">
                    <button
                      type="button"
                      className="pick"
                      aria-pressed={!double}
                      disabled={roundTwo}
                      onClick={() => setDoubleChoice(false)}
                    >
                      <b>One round</b>
                      <span>This round on its own</span>
                    </button>
                    <button
                      type="button"
                      className="pick"
                      aria-pressed={double}
                      disabled={roundTwo}
                      onClick={() => setDoubleChoice(true)}
                    >
                      {modeSticker('double', today)}
                      <b>The Double</b>
                      <span>Two halves, one total</span>
                    </button>
                  </div>
                  {double ? (
                    <p className="muted hint">
                      {roundTwo
                        ? 'This is the second half. Its scores are added to the first, and the board ranks the total.'
                        : 'Two halves that add up. This one ends at half-time, then the second half adds to it, and Share or Shaft, if it is on, is played for the whole total at the end.'}
                    </p>
                  ) : null}
                </div>

                {survey ? null : (
                  <>
                  <div className="stack">
                    <p className="eyebrow">Chasing the leader</p>
                    <div className="picker">
                      <button
                        type="button"
                        className="pick"
                        aria-pressed={!steal}
                        onClick={() => pick({ steal: false })}
                      >
                        <b>Nobody loses points</b>
                        <span>You only ever score your own</span>
                      </button>
                      <button
                        type="button"
                        className="pick"
                        aria-pressed={steal}
                        onClick={() => pick({ steal: true })}
                      >
                        {modeSticker('steal', today)}
                        <b>First right answer steals</b>
                        <span>Take {STEAL_SHARE}% off whoever is top</span>
                      </button>
                    </div>
                    {steal ? (
                      <p className="muted hint">
                        Every question, whoever gets it right first takes {STEAL_SHARE}% of the leader’s
                        score off them. The leader cannot steal from themselves, so staying in front is
                        its own risk. Nothing is created or destroyed — the points just change hands.
                      </p>
                    ) : null}
                  </div>

                  <div className="stack">
                    <p className="eyebrow">Against the house</p>
                    <div className="picker">
                      <button
                        type="button"
                        className="pick"
                        aria-pressed={!chaser}
                        onClick={() => pick({ chaser: false })}
                      >
                        <b>Just us</b>
                        <span>The usual round</span>
                      </button>
                      <button
                        type="button"
                        className="pick"
                        aria-pressed={chaser}
                        onClick={() => pick({ chaser: true })}
                      >
                        {modeSticker('chaser', today)}
                        <b>Against Mr Fries 🍟</b>
                        <span>The office versus the house</span>
                      </button>
                    </div>
                    {chaser ? (
                      <p className="muted hint">
                        Mr Fries answers every question too, and gets it right about as often as this
                        office does on one like it. The room takes a question when more than half of
                        you get it right. Your own scores carry on as normal.
                      </p>
                    ) : null}
                  </div>
                  </>
                )}

                {packId === 'picture' ? (
                  <div className="stack">
                    <p className="eyebrow">How the pictures show</p>
                    <div className="picker">
                      <button
                        type="button"
                        className="pick"
                        aria-pressed={!jigsaw}
                        onClick={() => setJigsaw(false)}
                      >
                        <b>As stills</b>
                        <span>The whole image from the start</span>
                      </button>
                      <button
                        type="button"
                        className="pick"
                        aria-pressed={jigsaw}
                        onClick={() => setJigsaw(true)}
                      >
                        {modeSticker('jigsaw', today)}
                        <b>As a 3×3 jigsaw</b>
                        <span>Tiles settle as the clock runs</span>
                      </button>
                    </div>
                    {jigsaw ? (
                      <p className="muted hint">
                        Same pictures, scrambled the same way on every device. Answering early is
                        reading a more broken image — that is the rank bonus doing its job.
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {shots.length > 0 ? (
                  <div className="stack">
                    <p className="eyebrow">Slop Cannon</p>
                    <p className="muted hint">
                      Unfinished ideas, tried on this round only. Everyone gets a Keep or Bin at the end.
                    </p>
                    <div className="picker">
                      {shots.map((shot) => {
                        const on = loaded.has(shot.id);
                        return (
                          <button
                            key={shot.id}
                            type="button"
                            className="pick"
                            aria-pressed={on}
                            onClick={() =>
                              setLoaded((current) => {
                                const next = new Set(current);
                                if (on) next.delete(shot.id);
                                else next.add(shot.id);
                                return next;
                              })
                            }
                          >
                            <b>{shot.title}</b>
                            <span>{shot.blurb}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <div className="stack">
            <p className="eyebrow">Choose a set</p>
            {shelvePacks(packs).map((shelf) => (
              <div className="shelf" key={shelf.id}>
                <p className="shelf__label">{shelf.label}</p>
                <div className="packs">
                  {shelf.packs.map((pack) => (
                    <button
                      type="button"
                      key={pack.id}
                      className={packClass(pack.id, leading, null)}
                      aria-pressed={pack.id === packId}
                      onClick={(event) => {
                        const card = event.currentTarget;
                        pressedRef.current = { card, top: card.getBoundingClientRect().top };
                        setPackId(pack.id);
                        if (pack.id !== 'picture') setJigsaw(false);
                        onBrowse?.(pack.id);
                      }}
                    >
                      <PackFace
                        pack={pack}
                        tally={tally}
                        leading={leading}
                        browsing={null}
                        fresh={isNewRound(pack.id, today)}
                      />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="stack">{yourSetUp}</div>

          {/*
            In the transport, as the host's button is on every other screen. With
            every option open it sat three screens down on a 1440×900 laptop.
          */}
          <div className="transport">
          <div className="btn-row">
          <button
            type="button"
            className="btn btn--primary"
            disabled={
              !selected
              || busy
              || playerEntries.length === 0
              || plan.count === 0
              || (packId !== null && packNeedsSound(packId) && muted)
            }
            onClick={() => packId && onStart(packId, plan, settings)}
          >
            {busy
              ? 'Loading questions…'
              : packId !== null && packNeedsSound(packId) && muted
                ? 'Turn sound on first'
                : 'Start the show'}
          </button>
          </div>
          </div>
        </section>
      ) : (
        <section className="stack stack--loose">
          {/*
            Advisory. The quizmaster still picks, sets the level and modes, and
            presses Start — the vote is a count on each card. See
            docs/decisions/lobby-vote.md.
          */}
          <div className="stack">
            <p className="eyebrow">Vote for a set</p>
            <p className="muted hint" aria-live="polite">
              {voteHint(voteTaps, votesLeft, yourVote !== undefined, quizmasterName)}
            </p>
            {shelvePacks(packs).map((shelf) => (
              <div className="shelf" key={shelf.id}>
                <p className="shelf__label">{shelf.label}</p>
                <div className="packs">
                  {shelf.packs.map((pack) => (
                    <button
                      type="button"
                      key={pack.id}
                      className={packClass(pack.id, leading, room.browsing)}
                      aria-pressed={pack.id === yourVote}
                      disabled={!onVote || votesLeft === 0}
                      onClick={() => {
                        if (votesLeft === 0) return;
                        setTapsHere((used) => used + 1);
                        onVote?.(nextVote(yourVote, pack.id));
                      }}
                    >
                      <PackFace
                        pack={pack}
                        tally={tally}
                        leading={leading}
                        browsing={room.browsing}
                        fresh={isNewRound(pack.id, today)}
                      />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="lede centre">
            Waiting for {quizmasterName ?? 'the quizmaster'} to choose a set and start the round.
          </p>
        </section>
      )}

      <TmdbNotice />
    </>
  );
}

/** The line above the cards: what a tap does, how many changes are left, or that it is locked. */
function voteHint(
  used: number,
  left: number,
  voted: boolean,
  quizmasterName: string | undefined,
): string {
  if (used === 0) {
    return `Tap the one you’d like to play. ${quizmasterName ?? 'The quizmaster'} sees the votes and has the final say.`;
  }
  if (left === 0) {
    return voted ? 'Your vote is locked in.' : 'You’ve used your taps.';
  }
  return `${left} ${left === 1 ? 'change' : 'changes'} left.`;
}

/** The New pill on a mode that is still inside its window. */
function modeSticker(mode: LobbyMode, today: string) {
  return isNewMode(mode, today) ? <NewSticker className="pick__new" /> : null;
}

function packClass(id: PackId, leading: PackId[], browsing: PackId | null): string {
  return [
    'pack',
    id === FEATURED_PACK ? 'pack--feature' : null,
    isFestivePack(id) ? 'pack--festive' : null,
    leading.includes(id) ? 'pack--leading' : null,
    browsing === id ? 'pack--browsing' : null,
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * What every pack card says, for the quizmaster and the room alike. `browsing`
 * is null on the quizmaster's own screen, where their highlight is already the
 * pressed card.
 */
function PackFace({
  pack,
  tally,
  leading,
  browsing,
  fresh,
}: {
  pack: PackSummary;
  tally: PackTally;
  leading: PackId[];
  browsing: PackId | null;
  fresh: boolean;
}) {
  const votes = tally[pack.id] ?? 0;
  return (
    <>
      {fresh ? <NewSticker className="pack__new" /> : null}
      {browsing === pack.id ? <span className="pack__tag">Quizmaster&rsquo;s looking</span> : null}
      {packNeedsSound(pack.id) ? (
        <span className="pack__sound" title="Plays sound">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4z" />
            <path d="M15.5 9a4.5 4.5 0 0 1 0 6" />
            <path d="M18 6.5a8 8 0 0 1 0 11" />
          </svg>
          <span className="sr-only">Plays sound.</span>
        </span>
      ) : null}
      <span className="pack__title">{pack.title}</span>
      <span className="pack__blurb">{pack.blurb}</span>
      <span className="pack__count">
        {pack.count.toLocaleString('en-GB')} questions
        {votes > 0 ? (
          <span className="pack__votes">
            {' · '}
            {votes} {votes === 1 ? 'vote' : 'votes'}
            {leading.includes(pack.id) ? ' · top' : ''}
          </span>
        ) : null}
      </span>
    </>
  );
}
