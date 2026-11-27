import { describe, expect, it } from 'vitest';
import { bestMatch, rank, similarity } from '../src/index';

const fruits = ['apple', 'maple', 'apply', 'banana'];

describe('rank()', () => {
  it('sorts from most to least similar and keeps ties in input order', () => {
    expect(rank('appel', fruits)).toEqual([
      { item: 'apple', target: 'apple', rating: 0.5, index: 0 },
      { item: 'apply', target: 'apply', rating: 0.5, index: 2 },
      { item: 'maple', target: 'maple', rating: 0.25, index: 1 },
      { item: 'banana', target: 'banana', rating: 0, index: 3 },
    ]);
  });

  it('is stable for many equal ratings', () => {
    const list = Array.from({ length: 50 }, (_, i) => (i % 2 ? 'xyz' : 'abc'));
    const indexes = rank('abc', list).map((m) => m.index);
    expect(indexes).toEqual([...list.keys()].filter((i) => i % 2 === 0).concat([...list.keys()].filter((i) => i % 2 === 1)));
  });

  it('threshold drops low ratings (and keeps equal ones)', () => {
    expect(rank('appel', fruits, { threshold: 0.5 }).map((m) => m.item)).toEqual(['apple', 'apply']);
    expect(rank('appel', fruits, { threshold: 0.51 })).toEqual([]);
  });

  it('limit returns the top results', () => {
    expect(rank('appel', fruits, { limit: 1 }).map((m) => m.item)).toEqual(['apple']);
    expect(rank('appel', fruits, { limit: 0 })).toEqual([]);
    expect(rank('appel', fruits, { limit: 10 })).toHaveLength(4);
  });

  it('uses the chosen algorithm and normalisation options', () => {
    const result = rank('MARTHA', ['marhta', 'martin', 'arthur'], { algorithm: 'jaroWinkler' });
    expect(result[0]?.item).toBe('marhta');
    expect(result[0]?.rating).toBeCloseTo(0.961111, 6);
    expect(rank('MARTHA', ['marhta'], { caseSensitive: true })[0]?.rating).toBe(0);
  });

  it('ratings equal similarity() with the same options', () => {
    const options = { algorithm: 'levenshtein' as const, ignoreAccents: true };
    for (const m of rank('Crème', ['creme', 'cream', 'crime'], options)) {
      expect(m.rating).toBe(similarity('Crème', m.target, options));
    }
  });

  it('returns an empty list for an empty input', () => {
    expect(rank('a', [])).toEqual([]);
  });
});

describe('key option', () => {
  const people = [
    { id: 1, name: 'Asha Verma', city: 'Pune' },
    { id: 2, name: 'Ravi Menon', city: 'Kochi' },
    { id: 3, name: 'Asha Varma', city: null },
    { id: 4, name: 'CK', city: 'Chennai' },
  ];

  it('a property name compares that field and returns the whole object', () => {
    const top = rank('asha verma', people, { key: 'name', limit: 2 });
    expect(top.map((m) => m.item.id)).toEqual([1, 3]);
    expect(top[0]).toEqual({ item: people[0], target: 'Asha Verma', rating: 1, index: 0 });
  });

  it('a function can build the text', () => {
    const match = bestMatch('ravi kochi', people, { key: (p) => `${p.name} ${p.city ?? ''}` });
    expect(match?.item.id).toBe(2);
    expect(match?.target).toBe('Ravi Menon Kochi');
  });

  it('skips items where the key is null or undefined', () => {
    expect(rank('pune', people, { key: 'city' }).map((m) => m.index)).toEqual([0, 1, 3]);
    expect(rank('x', [null, { name: 'x' }, undefined], { key: 'name' }).map((m) => m.index)).toEqual([1]);
  });

  it('throws for non-string values and missing keys', () => {
    expect(() => rank('1', people, { key: 'id' })).toThrow('similarly: key value at index 0 is a number, not a string');
    expect(() => rank('a', people)).toThrow(
      'similarly: candidate at index 0 is an object, not a string. Use the key option to compare objects',
    );
    expect(() => rank('a', people, { key: 5 as unknown as 'name' })).toThrow('key must be a property name or a function');
  });
});

describe('bestMatch()', () => {
  it('returns the best candidate with its index', () => {
    expect(bestMatch('healed', ['edward', 'sealed', 'theatre'])).toEqual({ item: 'sealed', target: 'sealed', rating: 0.8, index: 1 });
  });

  it('first wins on ties, like findBestMatch', () => {
    expect(bestMatch('appel', fruits)?.index).toBe(0);
    expect(bestMatch('zzz', ['abc', 'def'])?.index).toBe(0);
  });

  it('agrees with rank()[0]', () => {
    for (const q of ['appel', 'banan', 'mapel', 'x', '']) expect(bestMatch(q, fruits)).toEqual(rank(q, fruits)[0]);
  });

  it('returns undefined for an empty list or when nothing reaches the threshold', () => {
    expect(bestMatch('a', [])).toBeUndefined();
    expect(bestMatch('appel', fruits, { threshold: 0.9 })).toBeUndefined();
  });

  it('checks its arguments', () => {
    expect(() => bestMatch(1 as unknown as string, fruits)).toThrow('similarly: the query must be a string, got a number');
    expect(() => bestMatch('a', 'abc' as unknown as string[])).toThrow('similarly: candidates must be an array, got a string');
    expect(() => bestMatch('a', fruits, { threshold: 1.5 })).toThrow('threshold must be from 0 to 1');
    expect(() => rank('a', fruits, { limit: -1 })).toThrow('limit must be a whole number');
    expect(() => rank('a', fruits, { limit: 1.5 })).toThrow(RangeError);
    expect(() => rank('a', [1 as unknown as string])).toThrow(TypeError);
  });
});
