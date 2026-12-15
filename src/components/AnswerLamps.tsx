import { useEffect, useState } from 'react';
import type { Player } from '../engine/state';

interface AnswerLampsProps {
  players: Record<string, Player>;
  /** Who has answered, as uids. See `lamps` in useRoom. */
  lit: ReadonlySet<string>;
  youUid: string | null;
  /** Seats the quizmaster has booted this round. See `benched` on the room. */
  benched?: Readonly<Record<string, true>>;
  /**
   * The quizmaster's boot: stop waiting for a seat, or bring it back. Absent on
   * every other device, where the strip stays a row of labels.
   */
  onBoot?: ((uid: string, booted: boolean) => void) | undefined;
}

/** How long a first tap on a name waits for the second before it lets go. */
export const BOOT_ARM_MS = 4_000;

/**
 * Who the room is still waiting on.
 *
 * Named, not anonymous — and that is a change of mind rather than an oversight
 * corrected. The row used to be a strip of identical dots, on the grounds that
 * watching the room commit is most of the tension in a live round. It is, but a
 * dot cannot be chased. The quizmaster's actual question is "who are we waiting
 * for", and counting lit circles does not answer it.
 *
 * What must not leak is *which lectern* somebody picked, and that is untouched:
 * this says a name has answered, never what they answered. Since W3 the answers
 * themselves are the host's alone, so who has answered comes from the lamps on
 * the Realtime Database, which cost no Firestore read at all.
 *
 * Ordered by arrival in the room and never by answer state, so a name keeps its
 * place all question. Sorting the answered to the front would make the row
 * reshuffle under the eye of the person trying to read it.
 *
 * **The boot** (Greg, 15 Dec 2026): on the quizmaster's screen a name still
 * waited on is a button. One tap asks "Boot Bea?", a second within a few
 * seconds boots: the room stops waiting for that seat, so the answer can come up
 * once everyone else is in (docs/decisions/early-reveal.md). The player keeps
 * their seat and their points, and can still answer. A booted name taps back in.
 */
export function AnswerLamps({ players, lit, youUid, benched = {}, onBoot }: AnswerLampsProps) {
  const [armed, setArmed] = useState<string | null>(null);

  useEffect(() => {
    if (armed === null) return;
    const timer = window.setTimeout(() => setArmed(null), BOOT_ARM_MS);
    return () => window.clearTimeout(timer);
  }, [armed]);

  const seats = Object.entries(players).sort(
    ([aUid, a], [bUid, b]) => a.joinedAt - b.joinedAt || aUid.localeCompare(bUid),
  );

  const answered = seats.filter(([uid]) => lit.has(uid)).length;
  const booted = seats.filter(([uid]) => benched[uid] === true && !lit.has(uid)).length;

  return (
    <div className="lamps">
      <span className="sr-only">
        {answered} of {seats.length} answered{booted > 0 ? `, ${booted} booted` : ''}
      </span>
      {seats.map(([uid, player]) => {
        const isIn = lit.has(uid);
        const isOut = benched[uid] === true && !isIn;
        const classes = ['lamp', isIn ? 'lamp--in' : '', isOut ? 'lamp--out' : '', uid === youUid ? 'lamp--you' : '']
          .filter(Boolean)
          .join(' ');

        // Somebody who has answered, or the quizmaster themself, is never booted.
        if (!onBoot || isIn || uid === youUid) {
          return (
            <span className={classes} key={uid} aria-hidden="true">
              {player.name}
            </span>
          );
        }

        if (isOut) {
          return (
            <button
              type="button"
              className={`${classes} lamp--boot`}
              key={uid}
              aria-label={`Bring ${player.name} back: wait for them again`}
              onClick={() => onBoot(uid, false)}
            >
              {player.name}
            </button>
          );
        }

        const asking = armed === uid;
        return (
          <button
            type="button"
            className={`${classes} lamp--boot${asking ? ' lamp--asking' : ''}`}
            key={uid}
            aria-label={asking ? `Boot ${player.name}: tap again to stop waiting for them` : `Boot ${player.name}`}
            onClick={() => {
              if (asking) {
                setArmed(null);
                onBoot(uid, true);
              } else {
                setArmed(uid);
              }
            }}
          >
            {asking ? `Boot ${player.name}?` : player.name}
          </button>
        );
      })}
    </div>
  );
}
