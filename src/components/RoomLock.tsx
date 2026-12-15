interface RoomLockProps {
  locked: boolean;
  onChange: (locked: boolean) => void;
}

/**
 * The quizmaster's lock (PROJ-236, D22 and D39): while it is on, nobody new can
 * take a seat. Off by default, so anyone can join a round already running, as
 * they always could. Shown to the quizmaster only, in every phase — a group of
 * strangers usually wants it once everybody is in, which may be mid-round.
 *
 * One button that says what the room is now and what pressing it does, rather
 * than a bare switch: "locked" on its own does not say who it keeps out.
 */
export function RoomLock({ locked, onChange }: RoomLockProps) {
  return (
    <div className="room-lock">
      <p className="room-lock__state" role="status">
        {locked ? 'Room locked: nobody new can join.' : 'Room open: anyone with the code can join.'}
      </p>
      <button
        type="button"
        className="btn btn--ghost btn--small"
        aria-pressed={locked}
        onClick={() => onChange(!locked)}
      >
        {locked ? 'Unlock' : 'Lock the room'}
      </button>
    </div>
  );
}
