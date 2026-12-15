import { doc, setDoc, Timestamp, type DocumentData, type Firestore } from 'firebase/firestore';

/**
 * Who has locked in on the question in play, for the early reveal
 * (docs/decisions/early-reveal.md).
 *
 * `rooms/{code}/locks/{questionId}` holds one field per player: the room's
 * `openedAt` as it stood when they locked. The vault's rule opens before the
 * clock only when every seat has a field and every field is this opening's
 * `openedAt`; the rule on `locks` lets a player write only their own field, and
 * only once their answer to this question has landed. `firestore.rules` has both.
 *
 * Firebase wiring only, with the database passed in, so the e2e rules spec calls
 * the very function the app does and nothing here reaches `src/firebase.ts`.
 */

export function lockDocPath(code: string, questionId: string): [string, string, string, string] {
  return ['rooms', code, 'locks', questionId];
}

/**
 * This player's lock: their own field, stamped with the opening it belongs to.
 * A merge, so a room's locks are built up one field per player and a stale field
 * from an earlier opening is overwritten rather than kept.
 */
export function writeLock(
  db: Firestore,
  code: string,
  questionId: string,
  uid: string,
  openedAt: Timestamp,
): Promise<void> {
  return setDoc(doc(db, ...lockDocPath(code, questionId)), { [uid]: openedAt }, { merge: true });
}

/** A locks document as milliseconds per uid. Anything that is not a timestamp is dropped. */
export function lockStampsFrom(data: DocumentData | undefined): Record<string, number> {
  const stamps: Record<string, number> = {};
  for (const [uid, value] of Object.entries(data ?? {})) {
    if (value instanceof Timestamp) stamps[uid] = value.toMillis();
  }
  return stamps;
}
