import { describe, expect, it } from 'vitest';
import { LONGER_PROMPT, LONG_PROMPT, WORDY_OPTION, optionsAreWordy, promptClassName, promptFit } from './textFit';

const of = (length: number) => 'x'.repeat(length);

describe('promptFit', () => {
  it('leaves an ordinary prompt at display size', () => {
    expect(promptFit('Which London Underground line was the first to be built?')).toBe('fits');
    expect(promptFit(of(LONG_PROMPT))).toBe('fits');
  });

  it('steps down once past the long mark, and again past the longer one', () => {
    expect(promptFit(of(LONG_PROMPT + 1))).toBe('long');
    expect(promptFit(of(LONGER_PROMPT))).toBe('long');
    expect(promptFit(of(LONGER_PROMPT + 1))).toBe('longer');
  });

  it('does not count padding a harvested prompt arrived with', () => {
    expect(promptFit(`  ${of(LONG_PROMPT)}  `)).toBe('fits');
  });

  it('puts the step on the class list beside `prompt`, never instead of it', () => {
    expect(promptClassName('Say what you see')).toBe('prompt');
    expect(promptClassName(of(LONG_PROMPT + 1))).toBe('prompt prompt--long');
    expect(promptClassName(of(LONGER_PROMPT + 1))).toBe('prompt prompt--longer');
  });
});

describe('optionsAreWordy', () => {
  it('is false for four short options', () => {
    expect(optionsAreWordy(['Torquay', 'Brighton', 'Margate', 'Weston-super-Mare'])).toBe(false);
  });

  it('is true when any one option is past the mark', () => {
    expect(optionsAreWordy(['Jaws', of(WORDY_OPTION + 1)])).toBe(true);
    expect(optionsAreWordy(['Jaws', of(WORDY_OPTION)])).toBe(false);
  });
});
