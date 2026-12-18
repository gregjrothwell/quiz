import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { MAX_NOTE, REPORT_GAP_MS, reportDoc, reportWait, waitText } from './problemReport';

const NONE = { room: null, phase: null, error: null };

describe('reportDoc', () => {
  test('carries the room, phase, last error and note', () => {
    expect(reportDoc({ room: 'B4X9QZ', phase: 'finished', error: 'Missing or insufficient permissions.' }, ' Scores froze ', 'index-abc', 'windows'))
      .toEqual({ build: 'index-abc', device: 'windows', room: 'B4X9QZ', phase: 'finished', error: 'Missing or insufficient permissions.', note: 'Scores froze' });
  });

  test('a blank note and no room leave those keys off', () => {
    expect(reportDoc(NONE, '   ', 'index-abc', 'mac')).toEqual({ build: 'index-abc', device: 'mac' });
  });

  test('clamps to the rules: note 200, error 300, build 32', () => {
    const doc = reportDoc({ room: null, phase: null, error: 'e'.repeat(400) }, 'n'.repeat(250), 'b'.repeat(40), 'linux');
    expect(doc.note).toHaveLength(MAX_NOTE);
    expect(doc.error).toHaveLength(300);
    expect(doc.build).toHaveLength(32);
  });

  test('drops what the rules would refuse rather than lose the report', () => {
    const doc = reportDoc({ room: 'TOO-LONG-ROOM', phase: 'warming-up', error: '' }, '', '', 'fridge' as 'other');
    expect(doc).toEqual({ build: 'dev', device: 'other' });
  });
});

describe('reportWait', () => {
  const now = 1_000_000_000;
  test('free when never sent', () => expect(reportWait(null, now)).toBe(0));
  test('waits out ten minutes', () => {
    expect(reportWait(now - 60_000, now)).toBe(REPORT_GAP_MS - 60_000);
    expect(reportWait(now - REPORT_GAP_MS, now)).toBe(0);
  });
  test('a stored time in the future or junk does not lock the button', () => {
    expect(reportWait(now + 60_000, now)).toBe(0);
    expect(reportWait(Number.NaN, now)).toBe(0);
  });
});

test('waitText rounds up and never says 0', () => {
  expect(waitText(1)).toBe('in 1 minute');
  expect(waitText(9 * 60_000 + 1)).toBe('in 10 minutes');
});

describe('the rules and the report agree', () => {
  // Offline, so drift fails in the run that caused it, as q1Trace.test.ts does for its block.
  const rules = readFileSync('firestore.rules', 'utf8');
  const block = rules.slice(rules.indexOf('match /problemReports/{reportId}'));
  const listed = (pattern: RegExp) =>
    (pattern.exec(block)?.[1] ?? '').split(',').map((key) => key.trim().replace(/'/g, '')).sort();

  test('exactly the keys reportDoc can write, plus the server stamp', () => {
    const full = reportDoc({ room: 'ABC123', phase: 'finished', error: 'e' }, 'n', 'index-x', 'mac');
    expect(listed(/hasOnly\(\[([^\]]+)\]\)/)).toEqual([...Object.keys(full), 'at'].sort());
    expect(listed(/hasAll\(\[([^\]]+)\]\)/)).toEqual(['at', 'build', 'device']);
  });

  test('the note and error ceilings are the ones the client clamps to', () => {
    expect(block).toContain(`textUpTo('note', ${MAX_NOTE})`);
    expect(block).toContain("textUpTo('error', 300)");
    expect(block).toContain('allow read, update, delete: if false;');
  });
});
