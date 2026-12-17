import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

/**
 * PROJ-241, A4: no answer can reach the site.
 *
 * `content/answers/` is committed (D23) and sits outside `public/`, so Vite does
 * not copy it. The other way in is an import: anything under `src/` that names
 * those files — `import x from '…/content/answers/…json'`, an
 * `import.meta.glob`, a `fetch` — would put answers in the bundle or on the
 * site, which undoes the sealing (`src/questions/seal.test.ts` guards the packs
 * themselves).
 */

const ROOT = resolve(import.meta.dirname, '..');

/** Text that would bring the answer files or their reader into a module. */
function namesAnswers(text: string): boolean {
  return /content\/answers|scripts\/answers|\bcontent\/\*/.test(text);
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

describe('the answers stay out of the site', () => {
  const sources = filesUnder(resolve(ROOT, 'src')).filter((path) => /\.(ts|tsx|js|jsx|css|html|json)$/.test(path));

  test('there are sources to check, so a move cannot quietly empty this suite', () => {
    expect(sources.length).toBeGreaterThan(100);
  });

  test('no file under src/ names the answer files', () => {
    // #given every file under src/
    // #when each is read for a path into content/answers
    const offenders = sources.filter((path) => namesAnswers(readFileSync(path, 'utf8'))).map((path) => relative(ROOT, path));

    // #then none has one
    expect(offenders).toEqual([]);
  });

  test('the check catches each way in', () => {
    // #given the forms an import of the answers could take
    // #then each is caught: the pass above means something
    expect(namesAnswers("import picture from '../../content/answers/picture.json';")).toBe(true);
    expect(namesAnswers("const all = import.meta.glob('/content/*/*.json');")).toBe(true);
    expect(namesAnswers("import { readAnswerFiles } from '../../scripts/answers';")).toBe(true);
    expect(namesAnswers("import { resolveAnswer } from './vault';")).toBe(false);
  });

  test('content/ is not under public/, so Vite never copies it', () => {
    expect(relative(resolve(ROOT, 'public'), resolve(ROOT, 'content')).startsWith('..')).toBe(true);
    expect(() => statSync(resolve(ROOT, 'public', 'content'))).toThrow();
  });
});
