/** Options that change the text before it is compared. */
export interface NormalizeOptions {
  /** Treat upper and lower case as different. Default `false`. */
  caseSensitive?: boolean;
  /** Remove all spaces, tabs and line breaks before comparing. Default `false`. */
  ignoreWhitespace?: boolean;
  /** Remove punctuation (Unicode category P, such as `.,!?-'"` and the Devanagari danda `।`). Default `false`. */
  ignorePunctuation?: boolean;
  /**
   * Remove accent marks from letters, so `café` matches `cafe`. Uses Unicode
   * NFKD and removes combining diacritical marks. Vowel signs in Indian scripts
   * are kept, because they change the word. Default `false`.
   */
  ignoreAccents?: boolean;
  /**
   * Compare by grapheme (what a reader sees as one character), so an emoji or
   * a Hindi syllable like `स्ते` counts as one character. Uses `Intl.Segmenter`
   * when the runtime has it. `false` compares UTF-16 code units, which is
   * faster but splits emoji. Default `true`.
   */
  graphemes?: boolean;
}

const WHITESPACE = /\s+/g;
const PUNCTUATION = /\p{P}+/gu;
// Combining Diacritical Marks, and their Extended, Supplement, for Symbols and Half Marks blocks.
const DIACRITICS = /[̀-ͯ᪰-᫿᷀-᷿⃐-⃿︠-︯]/g;
// Text below U+0300 has no combining marks: NFC leaves it alone and every
// UTF-16 code unit is one grapheme (except "\r\n", checked separately).
const SIMPLE = /^[\u0000-˿]*$/;
const NON_ASCII = /[^\u0000-\u007f]/;

/**
 * Applies the normalisation options to a string and returns the text that
 * would be compared. Text is first put into Unicode NFC form, so `é` typed as
 * one character or as `e` plus an accent are the same.
 *
 * @example
 * normalize('Crème Brûlée!', { ignoreAccents: true, ignorePunctuation: true }) // => 'creme brulee'
 */
export function normalize(text: string, options: NormalizeOptions = {}): string {
  assertString(text, 'text');
  return normalizeText(text, options ?? {});
}

/** @internal Same as {@link normalize} without the argument check. */
export function normalizeText(text: string, options: NormalizeOptions): string {
  let s = SIMPLE.test(text) ? text : text.normalize('NFC');
  if (!options.caseSensitive) s = s.toLowerCase();
  if (options.ignoreAccents && NON_ASCII.test(s)) {
    s = s.normalize('NFKD').replace(DIACRITICS, '').normalize('NFC');
  }
  if (options.ignorePunctuation) s = s.replace(PUNCTUATION, '');
  if (options.ignoreWhitespace) s = s.replace(WHITESPACE, '');
  return s;
}

interface GraphemeSegmenter {
  segment(input: string): Iterable<{ segment: string }>;
}

let segmenter: GraphemeSegmenter | null | undefined;

function getSegmenter(): GraphemeSegmenter | null {
  if (segmenter === undefined) {
    const Segmenter = (globalThis as { Intl?: { Segmenter?: new (locale?: string, options?: { granularity: string }) => GraphemeSegmenter } }).Intl?.Segmenter;
    segmenter = typeof Segmenter === 'function' ? new Segmenter(undefined, { granularity: 'grapheme' }) : null;
  }
  return segmenter;
}

/** @internal For tests: forget the cached segmenter so the next call looks again. */
export function resetSegmenter(): void {
  segmenter = undefined;
}

// Fallback when Intl.Segmenter is missing. Keeps together: CR LF, flag pairs,
// a letter with its combining marks, emoji with skin tones, variation
// selectors, tags and zero width joiner sequences, and Indic conjuncts joined
// by a virama (Devanagari, Bengali, Gujarati, Odia, Telugu, Malayalam).
const FALLBACK =
  /\r\n|\p{Regional_Indicator}{2}|[^\p{M}‍](?:‍\p{Extended_Pictographic}|[्্્୍్്]‍?\p{L}|[\p{M}‌‍︎️\u{1f3fb}-\u{1f3ff}\u{e0020}-\u{e007f}])*|[\s\S]/gu;

/** @internal Split into graphemes with a regular expression (used when Intl.Segmenter is missing). */
export function splitGraphemesFallback(text: string): string[] {
  return text.match(FALLBACK) ?? [];
}

/**
 * Splits a string into graphemes: the characters a reader sees. An emoji with
 * a skin tone, a flag, or a Hindi syllable stays in one piece. Uses
 * `Intl.Segmenter` when available, and a close approximation otherwise.
 *
 * @example
 * graphemes('नमस्ते 👍🏽') // => ['न', 'म', 'स्ते', ' ', '👍🏽']
 */
export function graphemes(text: string): string[] {
  assertString(text, 'text');
  if (SIMPLE.test(text) && text.indexOf('\r\n') === -1) return text.split('');
  const seg = getSegmenter();
  if (!seg) return splitGraphemesFallback(text);
  const out: string[] = [];
  for (const part of seg.segment(text)) out.push(part.segment);
  return out;
}

/**
 * @internal Gives each grapheme a number, so algorithms compare numbers.
 * A one-code-unit grapheme gets its char code; longer ones get numbers from 0x10000 up.
 */
export class Interner {
  private ids: Map<string, number> | undefined; // created on first use
  private next = 0x10000;

  id(grapheme: string): number {
    if (grapheme.length === 1) return grapheme.charCodeAt(0);
    const ids = (this.ids ??= new Map());
    let id = ids.get(grapheme);
    if (id === undefined) {
      id = this.next++;
      ids.set(grapheme, id);
    }
    return id;
  }
}

/** @internal Turns normalised text into an array of numbers, one per character. */
export function toUnits(text: string, useGraphemes: boolean, interner: Interner): Int32Array {
  if (!useGraphemes || (SIMPLE.test(text) && text.indexOf('\r\n') === -1)) {
    const out = new Int32Array(text.length);
    for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
    return out;
  }
  const seg = getSegmenter();
  const parts: Iterable<{ segment: string } | string> = seg ? seg.segment(text) : splitGraphemesFallback(text);
  const ids: number[] = [];
  for (const part of parts) ids.push(interner.id(typeof part === 'string' ? part : part.segment));
  return Int32Array.from(ids);
}

/** @internal Throws a TypeError when a value is not a string. */
export function assertString(value: unknown, name: string): asserts value is string {
  if (typeof value !== 'string') {
    throw new TypeError(`similarly: ${name} must be a string, got ${describe(value)}`);
  }
}

/** @internal A short description of a value's type for error messages. */
export function describe(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'an array';
  const type = typeof value;
  return type === 'object' ? 'an object' : type === 'undefined' ? 'undefined' : `a ${type}`;
}
