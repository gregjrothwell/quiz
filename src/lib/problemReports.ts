import { addDoc, collection, serverTimestamp, type Firestore } from 'firebase/firestore/lite';
import { buildFrom } from '../engine/clientError';
import { reportDoc, reportWait, type ProblemReportDoc, type ReportContext } from '../engine/problemReport';
import { deviceFrom } from '../engine/q1Trace';

/**
 * Where "Report a problem" writes (PROJ-242 PR 2, docs/decisions/tracing.md).
 * The shape and bounds are `src/engine/problemReport.ts`.
 *
 * Over Firestore Lite, as the error beacon is: a refusal costs its own request
 * and never closes the write stream the round is using.
 *
 * `Firestore` is a parameter so nothing here reaches `src/firebase.ts`.
 */

/** Files one report. Throws on refusal, for the rules cases; the app uses {@link createReporter}. */
export async function writeProblemReport(db: Firestore, doc: ProblemReportDoc): Promise<void> {
  await addDoc(collection(db, 'problemReports'), { ...doc, at: serverTimestamp() });
}

/** Per tab, so a reload does not reset the ten minutes (B3). */
const SENT_KEY = 'quiz.problemReportAt';

function readSentAt(): number | null {
  try {
    const stored = sessionStorage.getItem(SENT_KEY);
    return stored === null ? null : Number(stored);
  } catch {
    // Storage blocked (private mode, a locked-down browser): the page's own memory is the limit instead.
    return null;
  }
}

function writeSentAt(at: number): void {
  try {
    sessionStorage.setItem(SENT_KEY, String(at));
  } catch {
    // As above: without storage the in-memory time still holds for this page.
  }
}

export interface Reporter {
  /** Milliseconds until this tab may send again. */
  wait: (now?: number) => number;
  /** Sends one report. False when it was refused or this tab must wait. */
  send: (context: ReportContext, note: string) => Promise<boolean>;
}

/** One per page. `db` is a function so Firestore is not touched until somebody presses Send. */
export function createReporter(db: () => Firestore): Reporter {
  let sentAt: number | null = null;
  const lastSent = () => Math.max(sentAt ?? -Infinity, readSentAt() ?? -Infinity);
  const wait = (now = Date.now()) => {
    const last = lastSent();
    return reportWait(Number.isFinite(last) ? last : null, now);
  };

  return {
    wait,
    send: async (context, note) => {
      if (wait() > 0) return false;
      const build = buildFrom([...document.querySelectorAll('script[src]')].map((script) => script.getAttribute('src') ?? ''));
      const doc = reportDoc(context, note, build, deviceFrom(navigator.userAgent));
      try {
        await writeProblemReport(db(), doc);
      } catch {
        // The button says it did not send; nothing else is raised, so a refusal cannot report itself in a loop.
        return false;
      }
      sentAt = Date.now();
      writeSentAt(sentAt);
      return true;
    },
  };
}
