import {
  cosine,
  dice,
  hammingDistance,
  jaccard,
  jaro,
  jaroWinkler,
  lcsLength,
  levenshteinDistance,
  osaDistance,
  sameUnits,
} from './algorithms';
import { assertString, describe, Interner, normalizeText, toUnits, type NormalizeOptions } from './text';

/**
 * The algorithms {@link similarity} can use.
 *
 * - `'dice'` (default): shared pairs of characters. Same method as string-similarity.
 * - `'levenshtein'`: edit distance (insert, delete, replace).
 * - `'damerauLevenshtein'`: edit distance that also counts swapping two neighbours as one edit (optimal string alignment variant).
 * - `'jaro'`, `'jaroWinkler'`: matching characters nearby; Jaro-Winkler gives extra weight to a shared start. Good for names.
 * - `'jaccard'`, `'cosine'`: shared n-grams, two other ways to score them.
 * - `'lcs'`: longest common subsequence.
 * - `'hamming'`: positions that differ. Strings must have the same length.
 */
export type Algorithm =
  | 'dice'
  | 'levenshtein'
  | 'damerauLevenshtein'
  | 'jaro'
  | 'jaroWinkler'
  | 'jaccard'
  | 'cosine'
  | 'lcs'
  | 'hamming';

/** The algorithms {@link distance} can use. */
export type DistanceAlgorithm = 'levenshtein' | 'damerauLevenshtein' | 'hamming' | 'lcs';

/** Every algorithm name, in the order shown in the docs. */
export const algorithms: readonly Algorithm[] = Object.freeze([
  'dice',
  'levenshtein',
  'damerauLevenshtein',
  'jaro',
  'jaroWinkler',
  'jaccard',
  'cosine',
  'lcs',
  'hamming',
] as Algorithm[]);

const DISTANCE_ALGORITHMS: readonly DistanceAlgorithm[] = ['levenshtein', 'damerauLevenshtein', 'hamming', 'lcs'];

/** Options for {@link similarity}. */
export interface SimilarityOptions extends NormalizeOptions {
  /** Which algorithm to use. Default `'dice'`. */
  algorithm?: Algorithm;
  /** n-gram size for `'dice'`, `'jaccard'` and `'cosine'`. Default `2` (pairs of characters). */
  n?: number;
  /** Jaro-Winkler: weight for each shared starting character. Default `0.1`. */
  prefixScale?: number;
  /** Jaro-Winkler: how many starting characters can count. Default `4`. */
  maxPrefix?: number;
  /** Jaro-Winkler: only add the prefix bonus when the Jaro score is above this. Default `0.7`. Use `0` to always add it. */
  boostThreshold?: number;
}

/** Options for {@link distance}. */
export interface DistanceOptions extends NormalizeOptions {
  /** Which distance to measure. Default `'levenshtein'`. */
  algorithm?: DistanceAlgorithm;
  /**
   * Stop counting above this distance. When the real distance is larger, the
   * result is `maxDistance + 1`. Makes `'levenshtein'` and
   * `'damerauLevenshtein'` much faster for "is it close?" checks.
   * Default `Infinity`.
   */
  maxDistance?: number;
}

/** @internal Options after checking, with defaults filled in. */
export interface ResolvedSimilarity {
  algorithm: Algorithm;
  normalize: NormalizeOptions;
  graphemes: boolean;
  n: number;
  prefixScale: number;
  maxPrefix: number;
  boostThreshold: number;
}

function isAlgorithm(value: unknown): value is Algorithm {
  return typeof value === 'string' && (algorithms as readonly string[]).includes(value);
}

/** @internal Checks options and fills in defaults. */
export function resolveSimilarity(options: SimilarityOptions | undefined): ResolvedSimilarity {
  const o = options ?? {};
  const algorithm = o.algorithm ?? 'dice';
  if (!isAlgorithm(algorithm)) {
    throw new RangeError(`similarly: unknown algorithm ${JSON.stringify(algorithm)}. Use one of: ${algorithms.join(', ')}`);
  }
  const n = o.n ?? 2;
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`similarly: n must be a whole number of 1 or more, got ${String(n)}`);
  const prefixScale = o.prefixScale ?? 0.1;
  const maxPrefix = o.maxPrefix ?? 4;
  const boostThreshold = o.boostThreshold ?? 0.7;
  if (!Number.isInteger(maxPrefix) || maxPrefix < 0) {
    throw new RangeError(`similarly: maxPrefix must be a whole number of 0 or more, got ${String(maxPrefix)}`);
  }
  if (typeof prefixScale !== 'number' || !(prefixScale >= 0) || prefixScale * maxPrefix > 1) {
    throw new RangeError(`similarly: prefixScale must be 0 or more, and prefixScale * maxPrefix must be 1 or less, got ${String(prefixScale)}`);
  }
  if (typeof boostThreshold !== 'number' || !(boostThreshold >= 0 && boostThreshold <= 1)) {
    throw new RangeError(`similarly: boostThreshold must be from 0 to 1, got ${String(boostThreshold)}`);
  }
  return { algorithm, normalize: o, graphemes: o.graphemes ?? true, n, prefixScale, maxPrefix, boostThreshold };
}

/** @internal Normalised text and its character numbers. */
export function prepare(text: string, r: { normalize: NormalizeOptions; graphemes: boolean }, interner: Interner): Int32Array {
  return toUnits(normalizeText(text, r.normalize), r.graphemes, interner);
}

/** @internal Scores two prepared strings. */
export function score(a: Int32Array, b: Int32Array, r: ResolvedSimilarity): number {
  if (r.algorithm === 'hamming') {
    const d = hammingDistance(a, b);
    return a.length === 0 ? 1 : 1 - d / a.length;
  }
  if (sameUnits(a, b)) return 1;
  switch (r.algorithm) {
    case 'dice':
      return dice(a, b, r.n);
    case 'jaccard':
      return jaccard(a, b, r.n);
    case 'cosine':
      return cosine(a, b, r.n);
    case 'levenshtein':
      return 1 - levenshteinDistance(a, b) / Math.max(a.length, b.length);
    case 'damerauLevenshtein':
      return 1 - osaDistance(a, b) / Math.max(a.length, b.length);
    case 'jaro':
      return jaro(a, b);
    case 'jaroWinkler':
      return jaroWinkler(a, b, r.prefixScale, r.maxPrefix, r.boostThreshold);
    case 'lcs':
      return (2 * lcsLength(a, b)) / (a.length + b.length);
  }
}

/**
 * Returns how similar two strings are, as a number from 0 (nothing in common)
 * to 1 (the same after normalisation).
 *
 * By default it uses the Dice coefficient (like string-similarity), ignores
 * case, and compares graphemes, so emoji and Indian scripts are not split.
 *
 * @example
 * similarity('Healed', 'sealed')                              // => 0.8
 * similarity('MARTHA', 'MARHTA', { algorithm: 'jaroWinkler' }) // => 0.9611...
 */
export function similarity(a: string, b: string, options?: SimilarityOptions): number {
  assertString(a, 'the first argument');
  assertString(b, 'the second argument');
  const r = resolveSimilarity(options);
  const interner = new Interner();
  return score(prepare(a, r, interner), prepare(b, r, interner), r);
}

/**
 * Returns the edit distance between two strings: how many single-character
 * changes turn one into the other.
 *
 * - `'levenshtein'` (default): insertions, deletions and replacements.
 * - `'damerauLevenshtein'`: also swaps of two neighbouring characters (optimal string alignment variant).
 * - `'hamming'`: replacements only. The strings must have the same length.
 * - `'lcs'`: insertions and deletions only (length of both minus twice the longest common subsequence).
 *
 * Uses the same normalisation options and defaults as {@link similarity}.
 *
 * @example
 * distance('kitten', 'sitting')                       // => 3
 * distance('kitten', 'sitting', { maxDistance: 1 })   // => 2 (more than 1)
 */
export function distance(a: string, b: string, options?: DistanceOptions): number {
  assertString(a, 'the first argument');
  assertString(b, 'the second argument');
  const o = options ?? {};
  const algorithm = o.algorithm ?? 'levenshtein';
  if (!(DISTANCE_ALGORITHMS as readonly unknown[]).includes(algorithm)) {
    throw new RangeError(
      `similarly: distance() supports ${DISTANCE_ALGORITHMS.join(', ')}, got ${typeof algorithm === 'string' ? JSON.stringify(algorithm) : describe(algorithm)}. Use similarity() for the others`,
    );
  }
  const max = o.maxDistance ?? Infinity;
  if (!(Number.isInteger(max) || max === Infinity) || max < 0) {
    throw new RangeError(`similarly: maxDistance must be a whole number of 0 or more, got ${String(max)}`);
  }
  const interner = new Interner();
  const r = { normalize: o, graphemes: o.graphemes ?? true };
  const ua = prepare(a, r, interner);
  const ub = prepare(b, r, interner);
  let d: number;
  switch (algorithm) {
    case 'levenshtein':
      return levenshteinDistance(ua, ub, max);
    case 'damerauLevenshtein':
      return osaDistance(ua, ub, max);
    case 'hamming':
      d = hammingDistance(ua, ub);
      break;
    case 'lcs':
      if (Math.abs(ua.length - ub.length) > max) return max + 1;
      d = ua.length + ub.length - 2 * lcsLength(ua, ub);
      break;
  }
  return d > max ? max + 1 : d;
}
