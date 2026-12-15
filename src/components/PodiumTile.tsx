import { visibleCrowd } from '../engine/crowd';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

/**
 * A question arrives in order: the picture, the prompt, then the answers one at
 * a time (PROJ-178). The picture and the prompt are timed in the stylesheet
 * (`.still`, `.prompt`); these are the answers' share. The first waits for the
 * prompt to be mostly up, and with four answers the last is at rest 950ms in.
 *
 * It was `order * 70` from zero, which had the whole entrance nine-tenths done
 * in a third of a second (docs/decisions/question-screen.md).
 */
const ENTRANCE_AFTER_PROMPT_MS = 300;
const ENTRANCE_STEP_MS = 90;

/**
 * Where a lectern's entrance starts. After a lead-in the answers have been
 * waited for, so the first lands on the moment they are due and the prompt's
 * share of the delay is not spent twice (PROJ-179).
 */
function entranceDelayMs(order: number, led: boolean): number {
  return (led ? 0 : ENTRANCE_AFTER_PROMPT_MS) + order * ENTRANCE_STEP_MS;
}

/**
 * `hushed` is the drum roll — every lectern but your own pick, blacked out
 * while the verdict is held back. `gone` is what the also-rans become once it
 * lands: dropped away rather than merely dimmed, so the two survivors carry the
 * whole screen.
 */
/** `held` is a pick not yet locked in; `picked` is a locked one (docs/decisions/lock-in.md). */
export type TileState = 'idle' | 'held' | 'picked' | 'correct' | 'wrong' | 'hushed' | 'gone';

/** One player shown landing on this lectern during the reveal replay. */
export interface TileArrival {
  uid: string;
  name: string;
  elapsedMs: number;
  isYou: boolean;
  /**
   * When they first touched a lectern, and whether that was sooner than the
   * question could have been read.
   *
   * Only ever *shown* when `snap` is true. An ordinary change of mind is
   * nobody's business and stays invisible: putting "3.0s → 7.0s" over every
   * player who reconsidered would turn a marker aimed at one behaviour into
   * surveillance of a normal one.
   */
  firstMs: number;
  snap: boolean;
  /**
   * Stamped at the full window: a pick nobody locked in, locked for them at
   * the buzzer (docs/decisions/lock-in.md). Shown as "not locked" rather than
   * a time, which the office read as a broken clock on 2 November 2026. A
   * player who walked in mid-question is stamped the same way, and nothing
   * on another device can tell the two apart; that case is rare.
   */
  unlocked?: boolean;
}

interface PodiumTileProps {
  index: number;
  text: string;
  state: TileState;
  disabled: boolean;
  onPick: (index: number) => void;
  /** Position in the stagger, so the podiums light up in sequence. */
  order: number;
  /**
   * Who picked this lectern, in the order they got there. Empty until the
   * reveal — which lectern anybody chose is the one thing that must not leak
   * while the clock is running.
   */
  arrivals?: TileArrival[];
  /**
   * A line under the option, e.g. Survey Says' "2 said this". On the lectern
   * itself so it costs no height: anything stacked below the lecterns sits
   * under the desk on a phone.
   */
  note?: string | null;
  /**
   * Not on screen yet, during the lead-in. The lectern keeps its place and its
   * words, so nothing moves when it arrives, and is invisible and out of the
   * accessibility tree until then.
   */
  veiled?: boolean;
  /** Whether this question has a lead-in at all, which sets when the lecterns come in. */
  led?: boolean;
}

/**
 * Deliberately not `Intl.ListFormat`, which would have to be constructed
 * somewhere — and constructed at module scope on a browser that lacks it, the
 * throw takes the whole app down to a blank page rather than costing one
 * screen-reader sentence.
 */
function sentence(names: string[]): string {
  if (names.length < 2) return names[0] ?? 'nobody';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * One decimal place, because a chip reading `1.24s` is a number to read rather
 * than a time to glance at.
 *
 * **Known wrinkle since rank-based scoring, 20 August 2026.** Points now come
 * from the *order* of the correct answers rather than from a curve, so two
 * players a millisecond apart can show the same rounded time and be 100 points
 * apart. The display was left alone rather than quietly given a second decimal:
 * whether the chip should show the time or the position is a question about the
 * podium, not about scoring. See docs/decisions/scoring.md.
 */
function seconds(elapsedMs: number): string {
  return `${(elapsedMs / 1000).toFixed(1)}s`;
}

const CLASS_FOR_STATE: Record<TileState, string> = {
  idle: '',
  held: 'tile--held',
  picked: 'tile--picked',
  correct: 'tile--correct',
  wrong: 'tile--wrong',
  hushed: 'tile--hushed',
  gone: 'tile--gone',
};

/**
 * Not exported. It was, along with a `TILE_LETTERS` alias, so the floor
 * reflection could build inert copies of the lecterns with the same lighting.
 * That reflection is gone, and a tile's class name is nobody else's business.
 */
function tileClassName(state: TileState): string {
  return `tile ${CLASS_FOR_STATE[state]}`.trim();
}

/** One lit answer podium. The lamp strip along its base carries the verdict. */
export function PodiumTile({
  index,
  text,
  state,
  disabled,
  onPick,
  order,
  arrivals = [],
  note = null,
  veiled = false,
  led = false,
}: PodiumTileProps) {
  const letter = LETTERS[index] ?? '?';
  // Named for the screen reader, since the chips themselves are aria-hidden and
  // the marker would otherwise exist only for people who can see it.
  const snappers = arrivals.filter((arrival) => arrival.snap).map((arrival) => arrival.name);
  const crowd = visibleCrowd(arrivals);

  return (
    <button
      type="button"
      className={[
        tileClassName(state),
        veiled ? 'tile--veiled' : '',
        // The room's picks get a row of their own when they and the option
        // will not share one (global.css, `.tile--crowd`).
        arrivals.length > 0 ? 'tile--crowd' : '',
      ].filter(Boolean).join(' ')}
      style={{ animationDelay: `${entranceDelayMs(order, led)}ms` }}
      disabled={disabled}
      aria-pressed={state === 'picked' || state === 'held'}
      onClick={() => onPick(index)}
    >
      <span className="tile__letter" aria-hidden="true">
        {letter}
      </span>
      <span className="tile__text">
        {/* Green is the only thing that says so otherwise. */}
        {state === 'correct' ? <span className="sr-only">Right answer: </span> : null}
        {text}
        {note ? <span className="tile__note">{note}</span> : null}
      </span>

      {arrivals.length > 0 ? (
        <span className="tile__crowd">
          {/*
            The chips are a race being watched, not a list being read. Announced
            once as a sentence instead, so a screen reader gets the outcome
            rather than a name arriving every few hundred milliseconds.
          */}
          <span className="sr-only">
            Picked by {sentence(arrivals.map((arrival) => arrival.name))}
            {snappers.length > 0
              ? `. ${sentence(snappers)} committed before the question could be read.`
              : null}
          </span>
          {crowd.shown.map((arrival) => (
            <span
              key={arrival.uid}
              className={arrival.isYou ? 'tile__pick tile__pick--you' : 'tile__pick'}
              aria-hidden="true"
            >
              {/*
                Its own element so a long name can be cut short without
                taking the time with it. The full name is in the sentence above.
              */}
              <span className="tile__name">{arrival.name}</span>
              <i className={arrival.snap ? 'tile__snap' : undefined}>
                {arrival.snap && arrival.firstMs < arrival.elapsedMs
                  ? `${seconds(arrival.firstMs)} → `
                  : null}
                {arrival.unlocked ? 'not locked' : seconds(arrival.elapsedMs)}
              </i>
            </span>
          ))}
          {crowd.hidden > 0 ? (
            <span className="tile__pick tile__pick--more" aria-hidden="true">
              +{crowd.hidden}
            </span>
          ) : null}
        </span>
      ) : null}

      {/*
        There while veiled, though a veiled lectern is disabled: it takes width,
        and a lectern that gained it on landing wrapped its text and grew 9px
        under the pointer (measured, 25 November 2026).
      */}
      {disabled && !veiled ? null : (
        <span className="tile__key" aria-hidden="true">
          {letter} / {index + 1}
        </span>
      )}
    </button>
  );
}
