import type { Voice } from '../lib/sound';
import { anonymiseStoreUrl } from '../lib/apple-media';

export type { Voice };

export type Difficulty = 'easy' | 'medium' | 'hard';

export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;

/** How many questions a pack holds at each level. */
export type DifficultyCounts = Record<Difficulty, number>;

/**
 * What the lobby needs to describe a pack without downloading it. The
 * per-difficulty counts are what let the picker disable a level a pack cannot
 * fill, rather than silently serving a shorter round.
 */
export interface PackSummary {
  id: PackId;
  title: string;
  blurb: string;
  count: number;
  counts: DifficultyCounts;
  /** Picture pack: how many stills survive a 3×3. Absent on text packs. */
  jigsawCount?: number;
}

export const PACK_IDS = [
  'general-knowledge',
  'uk-leaning',
  'video-games',
  'mixed-bag',
  'music',
  'tv-and-film',
  'sport',
  'science',
  'history',
  'geography',
  'melody',
  'picture',
  'tunes',
  'flags',
  'sleeves',
  'screens',
  'catchphrase',
  'blanks',
  'prices',
  'artists',
  'themes',
  'random',
  'tags',
  'higher',
  // No answers anywhere: the room is the answer. docs/decisions/survey-says.md.
  'survey',
  // Full Fat Quiz of the Year 2026: a round walks the months in order.
  // docs/decisions/quiz-of-the-year.md.
  'year-2026',
] as const;

/**
 * Packs written by hand, not by `fetch-questions`. A re-harvest must not
 * overwrite their JSON or drop them from `index.json`.
 */
export const HAND_BUILT_PACK_IDS = [
  'melody',
  'picture',
  'tunes',
  'flags',
  'sleeves',
  'screens',
  'catchphrase',
  'blanks',
  'prices',
  'artists',
  'themes',
  'tags',
  'higher',
  'year-2026',
] as const;

/**
 * Packs no longer offered. Still in {@link PACK_IDS}, because kept rounds, the
 * season and the asked history name them; their JSON stays published so a
 * browser holding an old index can finish a round it started. Never in the
 * lobby, never dealt by Random Round, and left out of `index.json`.
 *
 * Sleeves, 15 December 2026 (Greg): an album's cover bears almost no relation
 * to its title, so the round played as a pick at random.
 */
export const RETIRED_PACK_IDS: readonly string[] = ['sleeves'];

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/**
 * Packs whose rounds walk their categories in a fixed order, and that order.
 *
 * Quiz of the Year's category is the month, shown as the chip on the question
 * screen, so a round spreads across the months and plays January first and
 * December last (`selectChronological`). The Ladder is not offered on these:
 * a climb by level and a walk through the calendar cannot both hold
 * (`availableFor`). docs/decisions/quiz-of-the-year.md, Greg's calls 5 and 8.
 */
export const CHRONOLOGICAL_PACKS: Partial<Record<string, readonly string[]>> = {
  'year-2026': MONTH_NAMES,
};

/**
 * Packs played on the Christmas set: warm lights and slow snow on the stage,
 * and a festive card in the lobby. Greg, 18 December 2026, for Quiz of the
 * Year ("some christmas styling"). Styling only: nothing about the round.
 */
export const FESTIVE_PACKS: readonly string[] = ['year-2026'];

export function isFestivePack(id: string | null | undefined): boolean {
  return id != null && FESTIVE_PACKS.includes(id);
}

/** The order a pack's rounds walk, or null for a pack drawn as usual. */
export function chronologicalOrder(packId: string): readonly string[] | null {
  return CHRONOLOGICAL_PACKS[packId] ?? null;
}

export function isRetiredPack(id: string): boolean {
  return RETIRED_PACK_IDS.includes(id);
}

/**
 * Packs that play a sound a player must hear.
 *
 * Sleeves since 29 September 2026: a song from the album plays with the
 * cover (from the start of the question since 30 September). A muted player can still answer from the cover, but
 * would miss a clue the rest of the room hears. See
 * docs/decisions/sleeves-song.md.
 *
 * Name the Artist is the same preview path as Name that Tune. A muted player
 * hears nothing they can answer from. Theme Tunes too.
 */
export function packNeedsSound(packId: PackId): boolean {
  // Random deals tunes and sleeves, so the lobby mute gate applies to the
  // whole round even though the room's pack id is not itself a music pack.
  return (
    packId === 'melody' ||
    packId === 'tunes' ||
    packId === 'sleeves' ||
    packId === 'artists' ||
    packId === 'themes' ||
    packId === 'random'
  );
}

/**
 * The answer window a pack is always played on, or null when the lobby's
 * choice stands.
 *
 * **Name that Tune is ten seconds**, Greg's call on 30 September 2026. On
 * fifteen, round `SQ8V` heard many of its clips sing their own titles: Apple's
 * preview is usually the chorus, and the chorus is where the title is. The
 * audit that trims clips (`npm run tune-audit`) misses a sung title often
 * enough that a shorter clip is the cheaper fix, and ten seconds is enough
 * music to place a song — that room's median answer was 4.0s.
 *
 * **Theme Tunes is ten seconds as well**, Greg's call on 24 October 2026:
 * several themes are sung, and a sung theme sings the programme's name. See
 * docs/decisions/tv-themes.md.
 *
 * Name the Artist does not lock. The answer is who is playing, so a sung
 * title is not the answer, and the lobby's window stands. See
 * docs/decisions/name-the-artist.md.
 *
 * **Higher or Lower is ten seconds** too, Greg's D2 on 24 October 2026: a
 * two-way call needs no more. docs/decisions/higher-or-lower.md.
 */
export function fixedDurationFor(packId: PackId): number | null {
  return packId === 'tunes' || packId === 'themes' || packId === 'higher' ? 10 : null;
}

export type PackId = (typeof PACK_IDS)[number];

/**
 * A question as harvested, with its answer. **Only the build scripts ever see
 * this shape**, and nothing that reaches a browser is built from it — the whole
 * point of the vault is that a player's device never holds the answer, and a
 * type that cannot travel is the cheapest way to keep that true.
 *
 * The invariant that actually matters is downstream of this one: **no file in
 * `public/packs/` may contain an answer**, since those ship as static files.
 * `seal.test.ts` checks it in both directions. This comment used to claim that
 * nothing under `src/` outside this file could name `correct`, which was never
 * true and could not have been enforced — ten files use the word, almost all of
 * it prose, and `correctIndex` is a legitimate runtime field.
 */
export interface Question {
  id: string;
  question: string;
  correct: string;
  incorrect: string[];
  category: string;
  difficulty: Difficulty;
  /**
   * Which corpus it came from. Only the Open Trivia DB half carries a real
   * difficulty rating, so a pack that has to be trimmed keeps those first —
   * dropping them would empty the easy and hard buckets and leave the level
   * picker offering rounds it cannot fill. Never published: `sealQuestion`
   * builds its result field by field, so this stays in the build scripts.
   */
  source: QuestionSource;
  /** Melody pack: the synth sequence. Never an answer. */
  voices?: Voice[];
  /** Picture / flags: content-hashed filename under `public/packs/images/`. */
  image?: string;
  /**
   * The still's pixel size, so the client can reserve its box before the bytes
   * arrive.
   *
   * Published deliberately. Without it an unloaded `<img>` at `width:100%;
   * height:auto` has no intrinsic ratio and resolves to **zero height** — which
   * is what Bret saw on 18 September 2026 and reported as "the images aren't
   * loading". There was nothing on screen to load *into*. Read off the file at
   * build time by `scripts/still-dimensions.ts`; seal-safe, because a width is
   * not an answer.
   */
  imageWidth?: number;
  imageHeight?: number;
  /**
   * On-screen credit when the licence requires it (CC BY). PD-Art / CC0 / NASA
   * stay in ATTRIBUTION.md only.
   */
  credit?: string;
  /** Picture pack: this still is a 3×3 jigsaw, not just a still. */
  jigsaw?: boolean;
  /**
   * iTunes 30s preview. Streamed from Apple at play time, never hosted.
   * Seal-safe: the clip *is* the question.
   */
  previewUrl?: string;
  /** Apple Music / iTunes Store page. Shown next to the preview. */
  storeUrl?: string;
  /** iTunes track or collection id, so a pack rebuild can refresh URLs. */
  trackId?: number;
  /** Seconds into the preview to start, for clips that open on a long intro. */
  previewStart?: number;
  /**
   * Seconds to play before stopping, counted from {@link previewStart}.
   *
   * There to cut a clip off before the singer says the answer. Apple picks the
   * preview's 30 seconds to be the most recognisable part of the track, which
   * for a lot of pop is the chorus, which is where the title is sung — so the
   * clip that is easiest to place is often the one that gives itself away.
   * Stopping early keeps Apple's opening, which is the recognisable half, and
   * loses only the half that was doing the telling. Absent means play out.
   */
  previewSeconds?: number;
  /**
   * iTunes artwork on Apple's CDN. Sleeves only — never hashed onto Pages,
   * which would be hosting the cover.
   */
  artworkUrl?: string;
  /** Square crop of a portrait poster, to hide typical title treatment. */
  posterCrop?: boolean;
}

export type QuestionSource = 'opentdb' | 'opentriviaqa' | 'hand';

/**
 * A question as published. The four options are there; which one is right is
 * not, and is not derivable — the options are written in a fixed sorted order
 * so their position carries no signal either.
 *
 * The answer lives in the `vault` collection in Firestore, which no client can
 * read. See docs/decisions/vault.md.
 */
export interface SealedQuestion {
  id: string;
  question: string;
  options: string[];
  category: string;
  difficulty: Difficulty;
  voices?: Voice[];
  image?: string;
  imageWidth?: number;
  imageHeight?: number;
  credit?: string;
  jigsaw?: boolean;
  previewUrl?: string;
  storeUrl?: string;
  trackId?: number;
  previewStart?: number;
  previewSeconds?: number;
  artworkUrl?: string;
  posterCrop?: boolean;
  /**
   * Show the options in the order the pack gives them, rather than shuffled.
   * The Price Was Right: four prices read low to high, and the pack has already
   * spread the answer evenly over the four places (`balancedPositions`), so the
   * order says nothing about which is right. docs/decisions/price-was-right.md.
   */
  ordered?: boolean;
}

/** Puts the options in an order that says nothing about which one is right. */
export function sealQuestion(question: Question): SealedQuestion {
  const sealed: SealedQuestion = {
    id: question.id,
    question: question.question,
    options: [question.correct, ...question.incorrect].sort((a, b) => a.localeCompare(b)),
    category: question.category,
    difficulty: question.difficulty,
  };
  if (question.voices && question.voices.length > 0) sealed.voices = question.voices;
  if (question.image) sealed.image = question.image;
  if (question.imageWidth !== undefined && question.imageWidth > 0) {
    sealed.imageWidth = question.imageWidth;
  }
  if (question.imageHeight !== undefined && question.imageHeight > 0) {
    sealed.imageHeight = question.imageHeight;
  }
  if (question.credit) sealed.credit = question.credit;
  if (question.jigsaw) sealed.jigsaw = true;
  if (question.previewUrl) sealed.previewUrl = question.previewUrl;
  if (question.storeUrl) sealed.storeUrl = anonymiseStoreUrl(question.storeUrl);
  if (question.trackId !== undefined) sealed.trackId = question.trackId;
  if (question.previewStart !== undefined && question.previewStart > 0) {
    sealed.previewStart = question.previewStart;
  }
  if (question.previewSeconds !== undefined && question.previewSeconds > 0) {
    sealed.previewSeconds = question.previewSeconds;
  }
  if (question.artworkUrl) sealed.artworkUrl = question.artworkUrl;
  if (question.posterCrop) sealed.posterCrop = true;
  return sealed;
}

export interface Pack {
  id: PackId;
  title: string;
  blurb: string;
  questions: SealedQuestion[];
}

export const PACK_META: Record<PackId, { title: string; blurb: string }> = {
  'general-knowledge': {
    title: 'General Knowledge',
    blurb: 'Proper general knowledge. The safe opener.',
  },
  'uk-leaning': {
    title: 'Best of British',
    blurb: 'Questions that land better on this side of the Atlantic.',
  },
  'video-games': { title: 'Video Games', blurb: 'Consoles, classics and boss fights.' },
  'mixed-bag': { title: 'Odds & Ends', blurb: 'Books, anime and everything unfiled.' },
  music: { title: 'Music', blurb: 'Chart history, bands and one-hit wonders.' },
  'tv-and-film': { title: 'TV & Film', blurb: 'The box and the big screen.' },
  sport: { title: 'Sport', blurb: 'Pitches, tracks and podiums.' },
  science: { title: 'Science', blurb: 'Nature, numbers and machines.' },
  history: { title: 'History', blurb: 'Everything that already happened.' },
  geography: { title: 'Geography', blurb: 'Places, borders and capitals.' },
  melody: {
    title: 'Classical',
    blurb: 'Public-domain melodies, played by the house synth.',
  },
  picture: {
    title: 'Fine Art',
    blurb: 'Paintings, a landmark and a photograph. Optional 3×3 jigsaw.',
  },
  tunes: {
    title: 'Name that Tune',
    blurb: 'A clip from Apple Music. Hear it again if you miss the hook.',
  },
  flags: {
    title: 'Flags',
    blurb: 'Countries and the home nations. No jigsaw — a scrambled Union Jack is still a Union Jack.',
  },
  sleeves: {
    title: 'Sleeves',
    blurb: 'Name the album from the cover. Artwork streamed from Apple, never stored here.',
  },
  screens: {
    title: 'On the box',
    blurb: 'Film and TV from a still. Untitled backdrops, no jigsaw.',
  },
  catchphrase: {
    title: 'Catchphrase',
    blurb: 'Say what you see. The options wait until halfway.',
  },
  blanks: {
    title: 'Blankety Blank',
    blurb: 'Fill the blank: sayings, ad slogans and TV catchphrases.',
  },
  prices: {
    title: 'The Price Was Right',
    blurb: 'Given a recent price, guess what it cost 5, 10, 20 or 30 years before.',
  },
  artists: {
    title: 'Name the Artist',
    blurb: 'A clip from Apple Music. Name who is playing, not the song.',
  },
  themes: {
    title: 'Theme Tunes',
    blurb: 'Name the programme from its theme.',
  },
  random: {
    title: 'Random Round',
    blurb: 'Film and TV, tunes and themes, Catchphrase, blanks, artists, a painting and a trivia question, in one round.',
  },
  tags: {
    title: 'The Price is Right',
    blurb: 'Here it is. What does it cost in the shops today?',
  },
  higher: {
    title: 'Higher or Lower',
    blurb: 'One price you are given, one you are not. Does it cost more or less?',
  },
  'year-2026': {
    title: 'Full Fat Quiz of the Year 2026',
    blurb: 'The year we had, a month at a time: news, sport, telly and the rest, January to mid-December.',
  },
  survey: {
    title: 'Survey Says',
    blurb: 'We asked the office. Tell us first, then guess what the room said.',
  },
};
