/**
 * The two functions of the deprecated `string-similarity` package (version 4),
 * with the same results, return shapes and errors.
 *
 * Based on string-similarity 4.0.4 by Akash Kurdekar (https://github.com/aceakash/string-similarity),
 * copyright (c) 2018 Akash Kurdekar. Its package.json lists the ISC licence; its LICENSE file has MIT text.
 */

/** One target string and its similarity score, as returned by {@link findBestMatch}. */
export interface Rating {
  /** The target string that was compared. */
  target: string;
  /** The similarity score from 0 (nothing in common) to 1 (the same). */
  rating: number;
}

/** The result of {@link findBestMatch}. */
export interface BestMatch {
  /** One rating per target string, in the same order as the input. */
  ratings: Rating[];
  /** The rating with the highest score. When scores tie, the first one wins. */
  bestMatch: Rating;
  /** The position of `bestMatch` in the target list. */
  bestMatchIndex: number;
}

const WHITESPACE = /\s+/g;

/**
 * Compares two strings and returns a similarity score from 0 to 1, using the
 * Dice coefficient on pairs of adjacent characters (bigrams).
 *
 * Works exactly like `compareTwoStrings` in string-similarity 4: whitespace is
 * removed, upper and lower case are different, and strings are split into
 * UTF-16 code units. For grapheme-aware, case-insensitive comparison use
 * {@link similarity} instead.
 *
 * @example
 * compareTwoStrings('healed', 'sealed') // => 0.8
 */
export function compareTwoStrings(first: string, second: string): number {
  // Same steps as string-similarity. A non-string argument throws the same TypeError.
  first = first.replace(WHITESPACE, '');
  second = second.replace(WHITESPACE, '');

  if (first === second) return 1; // identical or both empty
  const la = first.length;
  const lb = second.length;
  if (la < 2 || lb < 2) return 0;

  // A number key (two UTF-16 code units) stands for each bigram. Same result, fewer string copies.
  const bigrams = new Map<number, number>();
  for (let i = 0; i < la - 1; i++) {
    const key = first.charCodeAt(i) * 0x10000 + first.charCodeAt(i + 1);
    bigrams.set(key, (bigrams.get(key) ?? 0) + 1);
  }

  let intersectionSize = 0;
  for (let i = 0; i < lb - 1; i++) {
    const key = second.charCodeAt(i) * 0x10000 + second.charCodeAt(i + 1);
    const count = bigrams.get(key);
    if (count) {
      bigrams.set(key, count - 1);
      intersectionSize++;
    }
  }

  return (2.0 * intersectionSize) / (la + lb - 2);
}

/**
 * Compares one string with a list of strings and finds the most similar one.
 *
 * Works exactly like `findBestMatch` in string-similarity 4. It throws
 * `Error('Bad arguments: ...')` when the first argument is not a string, or the
 * second is not a non-empty array of strings.
 *
 * @example
 * findBestMatch('healed', ['edward', 'sealed', 'theatre']).bestMatch
 * // => { target: 'sealed', rating: 0.8 }
 */
export function findBestMatch(mainString: string, targetStrings: readonly string[]): BestMatch {
  if (!areArgsValid(mainString, targetStrings)) {
    throw new Error('Bad arguments: First argument should be a string, second should be an array of strings');
  }

  const ratings: Rating[] = [];
  let bestMatchIndex = 0;

  for (let i = 0; i < targetStrings.length; i++) {
    const currentTargetString = targetStrings[i] as string;
    const currentRating = compareTwoStrings(mainString, currentTargetString);
    ratings.push({ target: currentTargetString, rating: currentRating });
    if (currentRating > (ratings[bestMatchIndex] as Rating).rating) bestMatchIndex = i;
  }

  const bestMatch = ratings[bestMatchIndex] as Rating;
  return { ratings, bestMatch, bestMatchIndex };
}

function areArgsValid(mainString: unknown, targetStrings: unknown): boolean {
  if (typeof mainString !== 'string') return false;
  if (!Array.isArray(targetStrings)) return false;
  if (!targetStrings.length) return false;
  // Same check as string-similarity, including its quirk: a falsy non-string
  // (null, undefined, 0) passes here and makes compareTwoStrings throw a TypeError.
  if (targetStrings.find((s: unknown) => typeof s !== 'string')) return false;
  return true;
}
