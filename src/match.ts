import { prepare, resolveSimilarity, score, type SimilarityOptions } from './similarity';
import { assertString, describe, Interner } from './text';

/** A property name of `T`, with editor suggestions, or any other string. */
export type KeyName<T> = Extract<keyof T, string> | (string & {});

/** Options for {@link rank} and {@link bestMatch}. */
export interface MatchOptions<T> extends SimilarityOptions {
  /**
   * Which text to compare when the candidates are objects: a property name,
   * or a function that returns the text. Items where it gives `null` or
   * `undefined` are skipped.
   */
  key?: KeyName<T> | ((item: T, index: number) => string | null | undefined);
  /** Drop results with a rating below this (0 to 1). Default `0` (keep all). */
  threshold?: number;
  /** Return at most this many results. Default: no limit. */
  limit?: number;
}

/** One ranked candidate. */
export interface Match<T> {
  /** The candidate from your list (a string, or your object). */
  item: T;
  /** The text that was compared (the string itself, or the `key` value). */
  target: string;
  /** The similarity score from 0 to 1. */
  rating: number;
  /** The position of the item in your list. */
  index: number;
}

type Getter<T> = (item: T, index: number) => string | undefined;

function makeGetter<T>(key: MatchOptions<T>['key']): Getter<T> {
  if (key === undefined) {
    return (item, index) => {
      if (typeof item !== 'string') {
        throw new TypeError(
          `similarly: candidate at index ${index} is ${describe(item)}, not a string. Use the key option to compare objects`,
        );
      }
      return item;
    };
  }
  const read: (item: T, index: number) => unknown =
    typeof key === 'function'
      ? key
      : typeof key === 'string'
        ? (item) => (item == null ? undefined : (item as Record<string, unknown>)[key])
        : (() => {
            throw new TypeError(`similarly: key must be a property name or a function, got ${describe(key)}`);
          })();
  return (item, index) => {
    const value = read(item, index);
    if (value == null) return undefined;
    if (typeof value !== 'string') {
      throw new TypeError(`similarly: key value at index ${index} is ${describe(value)}, not a string`);
    }
    return value;
  };
}

interface Plan<T> {
  query: Int32Array;
  get: Getter<T>;
  threshold: number;
  limit: number;
  each(candidate: string): number;
}

function plan<T>(query: string, candidates: readonly T[], options: MatchOptions<T> | undefined): Plan<T> {
  assertString(query, 'the query');
  if (!Array.isArray(candidates)) {
    throw new TypeError(`similarly: candidates must be an array, got ${describe(candidates)}`);
  }
  const o = options ?? {};
  const r = resolveSimilarity(o);
  const threshold = o.threshold ?? 0;
  if (typeof threshold !== 'number' || !(threshold >= 0 && threshold <= 1)) {
    throw new RangeError(`similarly: threshold must be from 0 to 1, got ${String(threshold)}`);
  }
  const limit = o.limit ?? Infinity;
  if (!(Number.isInteger(limit) || limit === Infinity) || limit < 0) {
    throw new RangeError(`similarly: limit must be a whole number of 0 or more, got ${String(limit)}`);
  }
  const interner = new Interner();
  const q = prepare(query, r, interner);
  return {
    query: q,
    get: makeGetter(o.key),
    threshold,
    limit,
    each: (candidate) => score(q, prepare(candidate, r, interner), r),
  };
}

/**
 * Scores every candidate against the query and returns them from most to least
 * similar. Candidates with the same rating keep their original order.
 *
 * @example
 * rank('appel', ['apple', 'maple', 'apply', 'banana'], { limit: 2 })
 * // => [{ item: 'apple', target: 'apple', rating: 0.5, index: 0 }, { item: 'apply', ... }]
 */
export function rank<T>(query: string, candidates: readonly T[], options?: MatchOptions<T>): Match<T>[] {
  const p = plan(query, candidates, options);
  const out: Match<T>[] = [];
  if (p.limit === 0) return out;
  for (let i = 0; i < candidates.length; i++) {
    const item = candidates[i] as T;
    const target = p.get(item, i);
    if (target === undefined) continue;
    const rating = p.each(target);
    if (rating >= p.threshold) out.push({ item, target, rating, index: i });
  }
  out.sort((x, y) => y.rating - x.rating); // Array#sort is stable
  if (out.length > p.limit) out.length = p.limit;
  return out;
}

/**
 * Returns the candidate most similar to the query, or `undefined` when the list
 * is empty or nothing reaches the `threshold`. When ratings tie, the first one wins.
 *
 * @example
 * bestMatch('healed', ['edward', 'sealed', 'theatre'])
 * // => { item: 'sealed', target: 'sealed', rating: 0.8, index: 1 }
 */
export function bestMatch<T>(query: string, candidates: readonly T[], options?: MatchOptions<T>): Match<T> | undefined {
  const p = plan(query, candidates, options);
  let best: Match<T> | undefined;
  if (p.limit === 0) return best;
  for (let i = 0; i < candidates.length; i++) {
    const item = candidates[i] as T;
    const target = p.get(item, i);
    if (target === undefined) continue;
    const rating = p.each(target);
    if (rating >= p.threshold && (best === undefined || rating > best.rating)) best = { item, target, rating, index: i };
  }
  return best;
}
