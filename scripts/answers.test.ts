import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  ANSWERS_DIR,
  diffAnswers,
  filesTouched,
  formatAnswers,
  mergeAnswerFiles,
  staleRun,
  unanswered,
  UNANSWERED_PACKS,
  type Answers,
  type PackQuestions,
} from './answers';

/**
 * PROJ-241, A3: every question in every published pack has an answer in
 * `content/answers/`. CI's `vault` job seeds from those files and nothing else,
 * so a question without one would ship and stall at its first reveal.
 *
 * Failures name ids, never answers: some packs are played blind.
 */

const PACKS_DIR = resolve(import.meta.dirname, '..', 'public', 'packs');

function publishedPacks(): PackQuestions[] {
  return readdirSync(PACKS_DIR)
    .filter((name) => name.endsWith('.json') && name !== 'index.json')
    .map((name) => JSON.parse(readFileSync(join(PACKS_DIR, name), 'utf8')) as PackQuestions)
    .filter((pack) => (pack.questions?.length ?? 0) > 0);
}

function answerFiles(): Record<string, Answers> {
  const files: Record<string, Answers> = {};
  for (const name of readdirSync(ANSWERS_DIR).filter((entry) => entry.endsWith('.json'))) {
    files[name.slice(0, -'.json'.length)] = JSON.parse(readFileSync(join(ANSWERS_DIR, name), 'utf8')) as Answers;
  }
  return files;
}

describe('the committed answers', () => {
  const packs = publishedPacks();
  const files = answerFiles();
  const { answers, conflicts } = mergeAnswerFiles(files);

  test('there are packs and answers to check, so an emptied directory cannot pass', () => {
    // #given public/packs and content/answers
    // #then both hold something: a check over nothing reports green either way
    expect(packs.length).toBeGreaterThan(20);
    expect(Object.keys(answers).length).toBeGreaterThan(15_000);
  });

  test('every question in every published pack has an answer', () => {
    // #given every pack the site serves, and every committed answer
    // #when each question is looked up
    const gaps = unanswered(packs, answers);

    // #then none is missing, Survey Says excepted by name
    expect(gaps).toEqual([]);
  });

  test('the check fails when one answer is taken away', () => {
    // #given the real answers with one removed
    const pack = packs.find((candidate) => !UNANSWERED_PACKS.includes(candidate.id));
    const id = pack?.questions?.[0]?.id ?? '';
    const without: Answers = { ...answers };
    delete without[id];

    // #when the same check runs
    // #then it names that question: the allow case above means something
    expect(unanswered(packs, without)).toContainEqual({ pack: pack?.id, id });
  });

  test('each pack has its own file, holding exactly its questions', () => {
    // #given every answered pack
    for (const pack of packs.filter((candidate) => !UNANSWERED_PACKS.includes(candidate.id))) {
      // #then its file exists and has no answer that nothing asks
      const file = files[pack.id];
      expect(file, `content/answers/${pack.id}.json`).toBeDefined();
      const asked = new Set((pack.questions ?? []).map((question) => question.id));
      expect(Object.keys(file ?? {}).filter((id) => !asked.has(id)), pack.id).toEqual([]);
    }
  });

  test('no question is answered two ways by two files', () => {
    expect(conflicts).toEqual([]);
  });

  test('each file is written the one way, so a diff shows only what changed', () => {
    for (const [name, file] of Object.entries(files)) {
      expect(readFileSync(join(ANSWERS_DIR, `${name}.json`), 'utf8'), name).toBe(formatAnswers(file));
    }
  });
});

describe('mergeAnswerFiles', () => {
  test('an id in two packs with one answer is fine; with two it is a conflict', () => {
    const merged = mergeAnswerFiles({ a: { x: 'One', y: 'Two' }, b: { x: 'One', y: 'Deux' } });
    expect(merged.answers).toEqual({ x: 'One', y: 'Two' });
    expect(merged.conflicts).toEqual(['y']);
  });
});

describe('unanswered', () => {
  test('Survey Says needs no answers; any other pack does', () => {
    const packs = [
      { id: 'survey', questions: [{ id: 's1' }] },
      { id: 'science', questions: [{ id: 'q1' }, { id: 'q2' }] },
    ];
    expect(unanswered(packs, { q1: 'Iron' })).toEqual([{ pack: 'science', id: 'q2' }]);
  });
});

describe('diffAnswers', () => {
  test('new ids are added, corrected answers changed, removed ids left alone', () => {
    const before = { kept: 'Same', fixed: 'Wrong', gone: 'Old' };
    const after = { kept: 'Same', fixed: 'Right', fresh: 'New' };
    expect(diffAnswers(before, after)).toEqual({ added: ['fresh'], changed: ['fixed'] });
  });

  test('a re-sort that moves ids between files changes nothing', () => {
    const before = mergeAnswerFiles({ a: { x: '1' }, b: { y: '2' } }).answers;
    const after = mergeAnswerFiles({ a: { x: '1', y: '2' }, b: {} }).answers;
    expect(diffAnswers(before, after)).toEqual({ added: [], changed: [] });
  });
});

describe('filesTouched', () => {
  test('names the files an id set comes from, sorted', () => {
    expect(filesTouched({ b: { y: '2' }, a: { x: '1' }, c: { z: '3' } }, ['y', 'x'])).toEqual(['a', 'b']);
  });
});

describe('formatAnswers', () => {
  test('sorts keys and ends with a newline', () => {
    expect(formatAnswers({ b: '2', a: '1' })).toBe('{\n "a": "1",\n "b": "2"\n}\n');
  });
});

describe('staleRun', () => {
  test('a run older than the one that seeded last is stale; a re-run or newer one is not', () => {
    expect(staleRun('50131552561', '50131552562')).toBe(true);
    expect(staleRun('50131552561', '50131552561')).toBe(false);
    expect(staleRun('50131552562', '50131552561')).toBe(false);
  });

  test('a local run, or no record of the last run, is never stale', () => {
    expect(staleRun(undefined, '50131552561')).toBe(false);
    expect(staleRun('50131552561', 'local')).toBe(false);
    expect(staleRun('50131552561', undefined)).toBe(false);
  });
});
