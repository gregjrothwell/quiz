/**
 * How much type a question can afford, decided from its length alone.
 *
 * The prompt is set at display size, which a twelve-word question wears well and
 * a forty-word one does not: on 15 December 2026 (Science, `C4H5`, question 4) a
 * 207-character prompt ran to six lines on a 1536 × 730 laptop and put the
 * lecterns under the bottom bar, so the room scrolled to answer and the median
 * answer was the full window. Two steps down, chosen from the packs as shipped:
 * 24% of prompts are over {@link LONG_PROMPT} characters and 5.5% over
 * {@link LONGER_PROMPT}; a picture, tune or Catchphrase prompt never is.
 *
 * Characters rather than a measurement, so it is the same on every screen and a
 * unit test can say so. The type itself still scales with the window.
 */
export const LONG_PROMPT = 100;
export const LONGER_PROMPT = 160;

/**
 * An option past this wraps to three lines on a laptop lectern at the usual
 * size. About one question in twenty of the harvested packs has one.
 */
export const WORDY_OPTION = 40;

export type PromptFit = 'fits' | 'long' | 'longer';

export function promptFit(prompt: string): PromptFit {
  const length = prompt.trim().length;
  if (length > LONGER_PROMPT) return 'longer';
  if (length > LONG_PROMPT) return 'long';
  return 'fits';
}

/** The prompt's classes: `prompt`, plus the step down when it needs one. */
export function promptClassName(prompt: string): string {
  const fit = promptFit(prompt);
  return fit === 'fits' ? 'prompt' : `prompt prompt--${fit}`;
}

/** Whether any option is long enough to set the lecterns' text a step smaller. */
export function optionsAreWordy(options: readonly string[]): boolean {
  return options.some((option) => option.trim().length > WORDY_OPTION);
}
