import { ERROR_PHASES, MAX_BUILD, MAX_MESSAGE, MAX_ROOM } from './clientError';
import { TRACE_DEVICES, type TraceDevice } from './q1Trace';

/**
 * "Report a problem" (PROJ-242 PR 2, D26, criteria B1–B3,
 * docs/decisions/tracing.md). A player who sees something wrong says so in one
 * press: the room, the phase, the build, the device, the last error this page
 * showed or caught, and an optional note.
 *
 * Pure: the shape, the bounds and the ten-minute gap. `src/lib/problemReports.ts`
 * does the write; `firestore.rules` holds the same bounds.
 *
 * **No uid, no names.** The note is the player's own words, so it may hold a
 * name: it is read by `read-errors` on the Mac and never printed in the public
 * Monday summary, which counts reports only.
 */

/** The note's ceiling (call 5): enough for a sentence, not a letter. */
export const MAX_NOTE = 200;

/** One report per tab every ten minutes (B3). */
export const REPORT_GAP_MS = 10 * 60_000;

export interface ProblemReportDoc {
  build: string;
  device: TraceDevice;
  room?: string;
  phase?: string;
  /** The last error message this page showed or caught. */
  error?: string;
  note?: string;
}

export interface ReportContext {
  room: string | null;
  phase: string | null;
  error: string | null;
}

/** What the rules will take: clamped and trimmed, anything they would refuse left off. */
export function reportDoc(context: ReportContext, note: string, build: string, device: TraceDevice): ProblemReportDoc {
  const doc: ProblemReportDoc = {
    build: build.slice(0, MAX_BUILD) || 'dev',
    device: TRACE_DEVICES.includes(device) ? device : 'other',
  };
  if (context.room && context.room.length <= MAX_ROOM) doc.room = context.room;
  if (context.phase && (ERROR_PHASES as readonly string[]).includes(context.phase)) doc.phase = context.phase;
  if (context.error) doc.error = context.error.slice(0, MAX_MESSAGE);
  const said = note.trim().slice(0, MAX_NOTE).trim();
  if (said) doc.note = said;
  return doc;
}

/** Milliseconds until this tab may send again; 0 when it may now. */
export function reportWait(lastSentAt: number | null, now: number): number {
  if (lastSentAt === null || !Number.isFinite(lastSentAt) || lastSentAt > now) return 0;
  return Math.max(0, lastSentAt + REPORT_GAP_MS - now);
}

/** "in 7 minutes", rounded up so it never says 0. */
export function waitText(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  return `in ${minutes} minute${minutes === 1 ? '' : 's'}`;
}
