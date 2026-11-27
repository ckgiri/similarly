import { describe, expect, it } from 'vitest';
import { algorithms, distance, graphemes, similarity, type Algorithm } from '../src/index';
import { levenshteinBits, levenshteinDistance, levenshteinRow } from '../src/algorithms';
import { ASCII, pick, randomString, rng, UNICODE, WORDS } from './helpers';

const sim = (a: string, b: string, algorithm: Algorithm, extra: object = {}) =>
  similarity(a, b, { algorithm, caseSensitive: true, ...extra });

describe('textbook values', () => {
  it('Levenshtein', () => {
    expect(distance('kitten', 'sitting')).toBe(3);
    expect(distance('saturday', 'sunday')).toBe(3);
    expect(distance('flaw', 'lawn')).toBe(2);
    expect(distance('gumbo', 'gambol')).toBe(2);
    expect(distance('book', 'back')).toBe(2);
    expect(distance('', 'abc')).toBe(3);
    expect(distance('abc', '')).toBe(3);
    expect(distance('', '')).toBe(0);
    expect(distance('ca', 'abc')).toBe(3);
    expect(distance('intention', 'execution')).toBe(5);
    expect(sim('kitten', 'sitting', 'levenshtein')).toBeCloseTo(1 - 3 / 7, 12);
    expect(sim('', '', 'levenshtein')).toBe(1);
    expect(sim('abc', '', 'levenshtein')).toBe(0);
  });

  it('Damerau-Levenshtein (optimal string alignment)', () => {
    const d = (a: string, b: string) => distance(a, b, { algorithm: 'damerauLevenshtein', caseSensitive: true });
    expect(d('ca', 'ac')).toBe(1);
    expect(d('abcdef', 'abcfed')).toBe(2);
    // OSA: 3. The unrestricted Damerau-Levenshtein distance would be 2.
    expect(d('ca', 'abc')).toBe(3);
    expect(d('kitten', 'sitting')).toBe(3);
    expect(d('teh', 'the')).toBe(1);
    expect(d('', 'ab')).toBe(2);
    expect(distance('teh', 'the')).toBe(2);
    expect(sim('teh', 'the', 'damerauLevenshtein')).toBeCloseTo(2 / 3, 12);
  });

  it('Jaro and Jaro-Winkler', () => {
    expect(sim('MARTHA', 'MARHTA', 'jaro')).toBeCloseTo(0.944444, 6);
    expect(sim('MARTHA', 'MARHTA', 'jaroWinkler')).toBeCloseTo(0.961111, 6);
    expect(sim('DWAYNE', 'DUANE', 'jaro')).toBeCloseTo(0.822222, 6);
    expect(sim('DWAYNE', 'DUANE', 'jaroWinkler')).toBeCloseTo(0.84, 6);
    expect(sim('DIXON', 'DICKSONX', 'jaro')).toBeCloseTo(0.766667, 6);
    expect(sim('DIXON', 'DICKSONX', 'jaroWinkler')).toBeCloseTo(0.813333, 6);
    expect(sim('CRATE', 'TRACE', 'jaro')).toBeCloseTo(0.733333, 6);
    expect(sim('abc', 'xyz', 'jaro')).toBe(0);
    expect(sim('', 'a', 'jaro')).toBe(0);
    expect(sim('a', 'a', 'jaroWinkler')).toBe(1);
  });

  it('Jaro-Winkler options', () => {
    // Below the 0.7 boost threshold no prefix bonus is added...
    const j = sim('abcxyzpq', 'abcmnorst', 'jaro');
    expect(j).toBeLessThan(0.7);
    expect(sim('abcxyzpq', 'abcmnorst', 'jaroWinkler')).toBe(j);
    // ...unless boostThreshold is lowered.
    expect(sim('abcxyzpq', 'abcmnorst', 'jaroWinkler', { boostThreshold: 0 })).toBeCloseTo(j + 0.3 * (1 - j), 12);
    expect(sim('MARTHA', 'MARHTA', 'jaroWinkler', { prefixScale: 0.2 })).toBeCloseTo(0.944444 + 0.6 * 0.055556, 5);
    expect(sim('MARTHA', 'MARHTA', 'jaroWinkler', { maxPrefix: 1 })).toBeCloseTo(0.944444 + 0.1 * 0.055556, 5);
    expect(sim('abcdefgh', 'abcdefgx', 'jaroWinkler', { maxPrefix: 4 })).toBeLessThan(
      sim('abcdefgh', 'abcdefgx', 'jaroWinkler', { maxPrefix: 6, prefixScale: 0.1 }),
    );
  });

  it('Dice, Jaccard and cosine on bigrams', () => {
    // night: ni ig gh ht / nacht: na ac ch ht. One shared bigram.
    expect(sim('night', 'nacht', 'dice')).toBe(0.25);
    expect(sim('night', 'nacht', 'jaccard')).toBeCloseTo(1 / 7, 12);
    expect(sim('night', 'nacht', 'cosine')).toBeCloseTo(0.25, 12);
    expect(sim('healed', 'sealed', 'dice')).toBe(0.8);
    expect(sim('healed', 'sealed', 'jaccard')).toBeCloseTo(4 / 6, 12);
    expect(sim('healed', 'sealed', 'cosine')).toBeCloseTo(0.8, 12);
    // Repeated n-grams are counted: aaaa has three "aa".
    expect(sim('aaaa', 'aa', 'dice')).toBe(0.5);
    expect(sim('aaaa', 'aa', 'cosine')).toBeCloseTo(1, 12);
    expect(sim('a', 'b', 'dice')).toBe(0);
  });

  it('n changes the n-gram size', () => {
    expect(sim('night', 'nacht', 'dice', { n: 1 })).toBeCloseTo(0.6, 12); // n i g h t / n a c h t: n h t shared
    expect(sim('night', 'nacht', 'dice', { n: 3 })).toBe(0);
    expect(sim('abcde', 'abcdx', 'jaccard', { n: 3 })).toBeCloseTo(2 / 4, 12);
    expect(sim('ab', 'abc', 'dice', { n: 3 })).toBe(0);
    expect(sim('abc', 'abc', 'dice', { n: 5 })).toBe(1);
  });

  it('longest common subsequence', () => {
    // CLRS: LCS(ABCBDAB, BDCABA) has length 4.
    expect(sim('ABCBDAB', 'BDCABA', 'lcs')).toBeCloseTo(8 / 13, 12);
    expect(distance('ABCBDAB', 'BDCABA', { algorithm: 'lcs', caseSensitive: true })).toBe(13 - 8);
    expect(sim('AGGTAB', 'GXTXAYB', 'lcs')).toBeCloseTo(8 / 13, 12);
    expect(distance('kitten', 'sitting', { algorithm: 'lcs' })).toBe(5);
    expect(sim('abc', 'def', 'lcs')).toBe(0);
  });

  it('Hamming', () => {
    const h = (a: string, b: string) => distance(a, b, { algorithm: 'hamming', caseSensitive: true });
    expect(h('karolin', 'kathrin')).toBe(3);
    expect(h('karolin', 'kerstin')).toBe(3);
    expect(h('1011101', '1001001')).toBe(2);
    expect(h('2173896', '2233796')).toBe(3);
    expect(h('', '')).toBe(0);
    expect(sim('karolin', 'kathrin', 'hamming')).toBeCloseTo(4 / 7, 12);
    expect(sim('', '', 'hamming')).toBe(1);
  });

  it('Hamming throws a clear error for different lengths', () => {
    expect(() => distance('abc', 'abcd', { algorithm: 'hamming' })).toThrow(RangeError);
    expect(() => similarity('abc', 'abcd', { algorithm: 'hamming' })).toThrow(
      'similarly: hamming needs two strings of the same length, got 3 and 4 characters',
    );
    // Lengths are counted in graphemes: one emoji is one character.
    expect(distance('👍🏽a', 'xb', { algorithm: 'hamming' })).toBe(2);
  });
});

describe('maxDistance', () => {
  it('returns maxDistance + 1 when the distance is larger', () => {
    expect(distance('kitten', 'sitting', { maxDistance: 3 })).toBe(3);
    expect(distance('kitten', 'sitting', { maxDistance: 2 })).toBe(3);
    expect(distance('kitten', 'sitting', { maxDistance: 1 })).toBe(2);
    expect(distance('kitten', 'sitting', { maxDistance: 0 })).toBe(1);
    expect(distance('abc', 'abc', { maxDistance: 0 })).toBe(0);
    expect(distance('a', 'abcdef', { maxDistance: 2 })).toBe(3);
    expect(distance('ca', 'abc', { algorithm: 'damerauLevenshtein', maxDistance: 1 })).toBe(2);
    expect(distance('karolin', 'kathrin', { algorithm: 'hamming', maxDistance: 1 })).toBe(2);
    expect(distance('ABCBDAB', 'BDCABA', { algorithm: 'lcs', maxDistance: 4 })).toBe(5);
  });

  it('agrees with the full distance on random strings', () => {
    const random = rng(11);
    for (let i = 0; i < 300; i++) {
      const a = randomString(random, ['a', 'b', 'c', 'd'], 15);
      const b = randomString(random, ['a', 'b', 'c', 'd'], 15);
      const max = Math.floor(random() * 8);
      for (const algorithm of ['levenshtein', 'damerauLevenshtein', 'lcs'] as const) {
        const full = distance(a, b, { algorithm });
        expect(distance(a, b, { algorithm, maxDistance: max })).toBe(full > max ? max + 1 : full);
      }
    }
  });

  it('rejects bad values', () => {
    expect(() => distance('a', 'b', { maxDistance: -1 })).toThrow(RangeError);
    expect(() => distance('a', 'b', { maxDistance: 1.5 })).toThrow('maxDistance must be a whole number');
    expect(() => distance('a', 'b', { maxDistance: NaN })).toThrow(RangeError);
    expect(distance('a', 'b', { maxDistance: Infinity })).toBe(1);
  });
});

// Slow but obviously correct versions to check the fast ones.
function naiveLevenshtein(a: string[], b: string[]): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length]![b.length]!;
}

function naiveOsa(a: string[], b: string[]): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
    }
  return d[a.length]![b.length]!;
}

function naiveLcs(a: string[], b: string[]): number {
  const d = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i]![j] = a[i - 1] === b[j - 1] ? d[i - 1]![j - 1]! + 1 : Math.max(d[i - 1]![j]!, d[i]![j - 1]!);
  return d[a.length]![b.length]!;
}

describe('fast implementations agree with simple ones', () => {
  it('Levenshtein, OSA and LCS on 500 random pairs', () => {
    const random = rng(12);
    for (let i = 0; i < 500; i++) {
      const alphabet = i % 2 ? ['a', 'b', 'c'] : ASCII;
      const a = randomString(random, alphabet, 20);
      const b = random() < 0.3 ? a.slice(Math.floor(random() * 3)) + randomString(random, alphabet, 3) : randomString(random, alphabet, 20);
      const opts = { caseSensitive: true };
      expect(distance(a, b, opts)).toBe(naiveLevenshtein([...a], [...b]));
      expect(distance(a, b, { ...opts, algorithm: 'damerauLevenshtein' })).toBe(naiveOsa([...a], [...b]));
      expect(distance(a, b, { ...opts, algorithm: 'lcs' })).toBe(a.length + b.length - 2 * naiveLcs([...a], [...b]));
    }
  });

  it('long strings', () => {
    const random = rng(13);
    const a = randomString(random, ASCII, 3000);
    const b = a.slice(100) + randomString(random, ASCII, 50);
    expect(distance(a, b, { caseSensitive: true })).toBe(naiveLevenshtein([...a], [...b]));
  });
});

describe('properties on random strings', () => {
  const random = rng(14);
  const alphabets = [ASCII, ['a', 'b', 'c', ' '], [...UNICODE, 'a', 'b'], WORDS];
  const pairs: [string, string][] = [];
  for (let i = 0; i < 300; i++) {
    const alphabet = alphabets[i % alphabets.length]!;
    const a = randomString(random, alphabet, alphabet === WORDS ? 5 : 15);
    pairs.push([a, random() < 0.3 ? a : randomString(random, alphabet, alphabet === WORDS ? 5 : 15)]);
  }

  for (const algorithm of algorithms) {
    it(`${algorithm}: range 0 to 1, symmetric, 1 for identical strings`, () => {
      for (const [a0, b0] of pairs) {
        const a = a0;
        let b = b0;
        if (algorithm === 'hamming') {
          // Same length in graphemes: replace some of them.
          b = graphemes(a).map((g, i) => (i % 3 === 1 ? 'x' : g)).join('');
          try {
            similarity(a, b, { algorithm });
          } catch {
            continue; // lowercasing changed the length; covered by its own test
          }
        }
        const ab = similarity(a, b, { algorithm });
        const ba = similarity(b, a, { algorithm });
        expect(ab).toBeGreaterThanOrEqual(0);
        expect(ab).toBeLessThanOrEqual(1);
        expect(ab).toBe(ba);
        expect(similarity(a, a, { algorithm })).toBe(1);
      }
    });
  }

  it('Dice and Jaccard are linked: dice = 2J / (1 + J)', () => {
    for (const [a, b] of pairs) {
      const j = similarity(a, b, { algorithm: 'jaccard' });
      const d = similarity(a, b, { algorithm: 'dice' });
      expect(d).toBeCloseTo((2 * j) / (1 + j), 12);
    }
  });

  it('distances are symmetric and Levenshtein <= OSA bounds hold', () => {
    for (const [a, b] of pairs) {
      const lev = distance(a, b);
      expect(distance(b, a)).toBe(lev);
      const osa = distance(a, b, { algorithm: 'damerauLevenshtein' });
      expect(osa).toBeLessThanOrEqual(lev);
      expect(distance(a, b, { algorithm: 'lcs' })).toBeGreaterThanOrEqual(lev);
    }
  });

  it('Jaro-Winkler is never below Jaro', () => {
    for (const [a, b] of pairs) {
      expect(similarity(a, b, { algorithm: 'jaroWinkler' })).toBeGreaterThanOrEqual(similarity(a, b, { algorithm: 'jaro' }));
    }
  });

  it('pick() is deterministic', () => {
    expect(pick(rng(1), ['x', 'y', 'z'])).toBe(pick(rng(1), ['x', 'y', 'z']));
  });
});

describe('option and argument errors', () => {
  it('rejects non-strings with a clear message', () => {
    expect(() => similarity(1 as unknown as string, 'a')).toThrow('similarly: the first argument must be a string, got a number');
    expect(() => similarity('a', null as unknown as string)).toThrow('similarly: the second argument must be a string, got null');
    expect(() => distance(undefined as unknown as string, 'a')).toThrow(TypeError);
  });

  it('rejects unknown algorithms and bad numbers', () => {
    expect(() => similarity('a', 'b', { algorithm: 'soundex' as Algorithm })).toThrow(
      'similarly: unknown algorithm "soundex". Use one of: dice, levenshtein, damerauLevenshtein, jaro, jaroWinkler, jaccard, cosine, lcs, hamming',
    );
    expect(() => distance('a', 'b', { algorithm: 'dice' as 'lcs' })).toThrow(
      'similarly: distance() supports levenshtein, damerauLevenshtein, hamming, lcs, got "dice". Use similarity() for the others',
    );
    expect(() => similarity('a', 'b', { n: 0 })).toThrow('n must be a whole number of 1 or more');
    expect(() => similarity('a', 'b', { n: 1.5 })).toThrow(RangeError);
    expect(() => similarity('a', 'b', { algorithm: 'jaroWinkler', prefixScale: 0.3 })).toThrow('prefixScale');
    expect(() => similarity('a', 'b', { maxPrefix: -1 })).toThrow('maxPrefix');
    expect(() => similarity('a', 'b', { boostThreshold: 2 })).toThrow('boostThreshold');
  });
});

describe('both Levenshtein implementations', () => {
  const units = (s: string, big: boolean) => Int32Array.from([...s].map((c) => c.charCodeAt(0) + (big ? 0x10000 : 0)));

  it('bit-parallel and single-row versions agree with the simple one across block sizes', () => {
    const random = rng(15);
    for (let i = 0; i < 400; i++) {
      const alphabet = i % 3 === 0 ? ['a', 'b'] : i % 3 === 1 ? ['a', 'b', 'c', 'd', 'e'] : ASCII;
      const length = [5, 31, 32, 33, 63, 64, 65, 100, 150][i % 9]!;
      const a = randomString(random, alphabet, length);
      const b = random() < 0.5 ? a.slice(Math.floor(random() * 4)) + randomString(random, alphabet, 4) : randomString(random, alphabet, length);
      const big = i % 4 === 0; // numbers above 0xFFFF, as used for multi-code-unit graphemes
      const [s, l] = a.length <= b.length ? [a, b] : [b, a];
      const ua = units(s, big);
      const ub = units(l, big);
      const expected = naiveLevenshtein([...s], [...l]);
      expect(levenshteinBits(ua, ub, 0, ua.length, ub.length, Infinity)).toBe(expected);
      expect(levenshteinRow(ua, ub, 0, ua.length, ub.length, Infinity)).toBe(expected);
      const max = Math.floor(random() * 10);
      const capped = (d: number) => (d > max ? max + 1 : d);
      expect(capped(levenshteinBits(ua, ub, 0, ua.length, ub.length, max))).toBe(capped(expected));
      expect(capped(levenshteinRow(ua, ub, 0, ua.length, ub.length, max))).toBe(capped(expected));
      expect(levenshteinDistance(ua, ub, max)).toBe(capped(expected));
    }
  });
});
