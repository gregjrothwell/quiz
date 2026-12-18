import { describe, expect, test } from 'vitest';
import { checkEntry, checkYear, loadYear, YEAR_MIN_DECEMBER, YEAR_MIN_PER_MONTH, type YearEntry } from './year-data';
import { buildYearPack } from './write-year-pack';

/*
  The rules every Quiz of the Year question must meet (A2, A8) and the counts
  the pack needs (A1). Synthetic entries only: the real pack is played blind,
  so nothing here quotes it, and every failure names a slug and a rule.
*/

function entry(overrides: Partial<YearEntry> = {}): YearEntry {
  return {
    slug: 'y26-03-01',
    question: 'Which synthetic thing happened?',
    correct: 'Alpha',
    incorrect: ['Bravo', 'Charlie', 'Delta'],
    difficulty: 'medium',
    topic: 'news',
    eventDate: '2026-03-14',
    sources: [{ url: 'https://www.bbc.co.uk/news/synthetic', publisher: 'BBC News' }],
    checked: '2026-12-18',
    ...overrides,
  };
}

function rules(overrides: Partial<YearEntry>, month = 3, cutoff = '2026-12-18'): string[] {
  return checkEntry(entry(overrides), month, cutoff).map((problem) => problem.rule);
}

describe('checkEntry — A2 and A8', () => {
  test('a good entry passes', () => {
    expect(rules({})).toEqual([]);
  });

  test('the event must be in 2026, in its own month, by the cut-off', () => {
    expect(rules({ eventDate: '2025-03-14' })).toContain('eventDate is not in 2026');
    expect(rules({ eventDate: '2026-04-01' })).toContain('eventDate is not in the file month');
    expect(rules({ slug: 'y26-12-01', eventDate: '2026-12-19' }, 12)).toContain('eventDate is after the cut-off');
    expect(rules({ slug: 'y26-12-01', eventDate: '2026-12-18' }, 12)).toEqual([]);
    expect(rules({ eventDate: '14 March' })).toContain('eventDate is not YYYY-MM-DD');
  });

  test('a source that is not Wikipedia, https, with a publisher', () => {
    expect(rules({ sources: [] })).toContain('no source');
    expect(
      rules({ sources: [{ url: 'https://en.wikipedia.org/wiki/2026_in_the_United_Kingdom', publisher: 'Wikipedia' }] }),
    ).toContain('no source other than Wikipedia');
    expect(rules({ sources: [{ url: 'http://example.org/a', publisher: 'X' }] })).toContain('a source url is not https');
    expect(rules({ sources: [{ url: 'https://www.bbc.co.uk/a', publisher: ' ' }] })).toContain('a source has no publisher');
  });

  test('no month, date or "current" in the question; no month as an option; no answer in the question', () => {
    expect(rules({ question: 'In which month did the synthetic thing happen?' })).toEqual(
      expect.arrayContaining([expect.stringContaining('banned phrase')]),
    );
    expect(rules({ question: 'Who is currently in charge of the synthetic thing?' })).toEqual(
      expect.arrayContaining([expect.stringContaining('banned phrase')]),
    );
    expect(rules({ question: 'When did the synthetic thing happen?' })).toEqual(
      expect.arrayContaining([expect.stringContaining('banned phrase')]),
    );
    expect(rules({ incorrect: ['May', 'Charlie', 'Delta'] })).toContain('an option is a month name');
    expect(rules({ question: 'Which Alpha-shaped thing happened?' })).toContain('the answer appears in the question');
  });

  test('four different options, each short; a question that ends with a question mark', () => {
    expect(rules({ incorrect: ['Bravo', 'Charlie'] })).toContain('needs exactly three wrong options');
    expect(rules({ incorrect: ['Bravo', 'alpha', 'Delta'] })).toContain('two options are the same');
    expect(rules({ incorrect: ['Bravo', 'Charlie', 'D'.repeat(49)] })).toContain('an option is over 48 characters');
    expect(rules({ question: 'Which synthetic thing happened.' })).toContain('question does not end with ?');
    expect(rules({ question: `${'W'.repeat(160)}?` })).toContain('question over 160 characters');
  });

  test('the slug carries the file month, and the research date is recent', () => {
    expect(rules({ slug: 'y26-04-01' })).toContain('slug month is not the file month');
    expect(rules({ slug: 'march-1' })).toContain('slug is not y26-MM-NN');
    expect(rules({ checked: '2026-06-01' })).toContain('checked predates this research');
  });

  test('a problem names the slug and the rule, never the content', () => {
    const problems = checkEntry(entry({ question: 'In which month did Alpha happen' }), 3);
    for (const problem of problems) {
      expect(problem.slug).toBe('y26-03-01');
      expect(problem.rule).not.toMatch(/Alpha|happen/);
    }
  });
});

describe('checkYear — A1', () => {
  function month(m: number, n: number, levels: YearEntry['difficulty'][] = ['easy', 'medium', 'hard']): YearEntry[] {
    const mm = String(m).padStart(2, '0');
    return Array.from({ length: n }, (_, i) =>
      entry({
        slug: `y26-${mm}-${String(i + 1).padStart(2, '0')}`,
        correct: `Answer ${m}-${i}`,
        incorrect: [`Wrong ${m}-${i}-a`, `Wrong ${m}-${i}-b`, `Wrong ${m}-${i}-c`],
        difficulty: levels[i % levels.length] ?? 'medium',
        eventDate: `2026-${mm}-10`,
      }),
    );
  }

  function year(perMonth: number, december: number): Map<number, YearEntry[]> {
    return new Map(Array.from({ length: 12 }, (_, i) => [i + 1, month(i + 1, i === 11 ? december : perMonth)]));
  }

  test('fifteen a month passes', () => {
    expect(checkYear(year(15, 15))).toEqual([]);
  });

  test('the floors after the check: 12 a month, 4 in December', () => {
    expect(checkYear(year(YEAR_MIN_PER_MONTH, YEAR_MIN_DECEMBER))).toEqual([]);
    const short = checkYear(year(YEAR_MIN_PER_MONTH - 1, YEAR_MIN_DECEMBER - 1)).map((p) => p.rule);
    expect(short.filter((rule) => rule.startsWith(`${YEAR_MIN_PER_MONTH - 1} questions`))).toHaveLength(11);
    expect(short).toContain(`${YEAR_MIN_DECEMBER - 1} questions, needs ${YEAR_MIN_DECEMBER}`);
  });

  test('every month needs an easy and a hard', () => {
    const byMonth = year(15, 15);
    byMonth.set(5, month(5, 15, ['medium']));
    const problems = checkYear(byMonth);
    expect(problems).toEqual(
      expect.arrayContaining([
        { slug: 'May', rule: 'no easy question' },
        { slug: 'May', rule: 'no hard question' },
      ]),
    );
  });

  test("a question that names another question's answer is caught", () => {
    const byMonth = year(15, 15);
    const jan = month(1, 15);
    const feb = month(2, 15);
    const target = feb[2];
    const asking = jan[12];
    if (target && asking) {
      target.correct = 'Synthetic Singer';
      asking.question = 'Synthetic Singer and which other act led the nominations?';
    }
    byMonth.set(1, jan);
    byMonth.set(2, feb);
    expect(checkYear(byMonth)).toContainEqual({ slug: 'y26-01-13', rule: 'names the answer to y26-02-03' });
    expect(checkYear(year(15, 15))).toEqual([]);
  });

  test('a slug used twice is caught across months', () => {
    const byMonth = year(15, 15);
    const may = month(5, 15);
    const first = may[0];
    if (first) may.push({ ...first, correct: 'Other', incorrect: ['P', 'Q', 'R'] });
    byMonth.set(5, may);
    expect(checkYear(byMonth)).toContainEqual({ slug: 'y26-05-01', rule: 'slug used twice' });
  });
});

describe('buildYearPack', () => {
  test('the month is the category, the answer is sealed out, and every question has an answer', () => {
    const byMonth = new Map<number, YearEntry[]>([
      [1, [entry({ slug: 'y26-01-01', eventDate: '2026-01-02' })]],
      [12, [entry({ slug: 'y26-12-01', eventDate: '2026-12-02', correct: 'Zulu' })]],
    ]);
    const { pack, answers } = buildYearPack(byMonth);
    expect(pack.id).toBe('year-2026');
    expect(pack.title).toBe('Full Fat Quiz of the Year 2026');
    expect(pack.questions.map((question) => question.category)).toEqual(['January', 'December']);
    for (const question of pack.questions) {
      expect(Object.keys(question)).not.toContain('correct');
      expect(question.options).toHaveLength(4);
      expect(answers[question.id]).toBeDefined();
      expect(question.options).toContain(answers[question.id]);
    }
    expect(JSON.stringify(pack)).not.toMatch(/eventDate|sources|bbc\.co\.uk/);
  });
});

describe('the real pack — A1, A2, A8', () => {
  test('every question in scripts/year-2026 meets every rule, and every month its floor', () => {
    // Slugs and rule names only, so a failure here spoils nothing.
    expect(checkYear(loadYear())).toEqual([]);
  });
});
