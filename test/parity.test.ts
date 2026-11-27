// Compares similarly's compareTwoStrings and findBestMatch with the real
// string-similarity 4.x package, result for result.
import { describe, expect, it } from 'vitest';
import stringSimilarity, { compareTwoStrings, findBestMatch, similarity } from '../src/index';
import { ASCII, original, pick, randomString, rng, UNICODE, WHITESPACE, WORDS } from './helpers';

let checked = 0;

function samePair(a: string, b: string): void {
  const ours = compareTwoStrings(a, b);
  const theirs = original.compareTwoStrings(a, b);
  if (!Object.is(ours, theirs)) {
    throw new Error(`compareTwoStrings(${JSON.stringify(a)}, ${JSON.stringify(b)}): ${ours} !== ${theirs}`);
  }
  // Swapped order too: neither package promises symmetry, so compare it as is.
  if (!Object.is(compareTwoStrings(b, a), original.compareTwoStrings(b, a))) {
    throw new Error(`compareTwoStrings swapped (${JSON.stringify(b)}, ${JSON.stringify(a)}) differs`);
  }
  checked++;
}

function sameBest(main: string, targets: string[]): void {
  const ours = JSON.stringify(findBestMatch(main, targets));
  const theirs = JSON.stringify(original.findBestMatch(main, targets));
  if (ours !== theirs) throw new Error(`findBestMatch(${JSON.stringify(main)}, ...) differs:\n${ours}\n${theirs}`);
  // JSON hides -0 and float details, so check each rating with Object.is as well.
  const a = findBestMatch(main, targets);
  const b = original.findBestMatch(main, targets);
  a.ratings.forEach((r, i) => expect(Object.is(r.rating, b.ratings[i]?.rating)).toBe(true));
  expect(a.bestMatch).toBe(a.ratings[a.bestMatchIndex]);
  checked++;
}

function sentence(random: () => number): string {
  const n = 1 + Math.floor(random() * 12);
  return Array.from({ length: n }, () => pick(random, WORDS)).join(pick(random, [' ', ' ', ' ', ', ', '  ', '\t']));
}

function mutate(random: () => number, s: string): string {
  const chars = s.split('');
  const edits = Math.floor(random() * 4);
  for (let e = 0; e < edits; e++) {
    const at = Math.floor(random() * (chars.length + 1));
    const kind = random();
    if (kind < 0.33) chars.splice(at, 1);
    else if (kind < 0.66) chars.splice(at, 0, pick(random, ASCII));
    else chars[at] = pick(random, ASCII);
  }
  return chars.join('');
}

describe('compareTwoStrings matches string-similarity exactly', () => {
  it('README examples of string-similarity', () => {
    expect(compareTwoStrings('healed', 'sealed')).toBe(0.8);
    expect(
      compareTwoStrings('Olive-green table for sale, in extremely good condition.', 'For sale: table in very good  condition, olive green in colour.'),
    ).toBe(original.compareTwoStrings('Olive-green table for sale, in extremely good condition.', 'For sale: table in very good  condition, olive green in colour.'));
  });

  it('random ASCII (400 pairs)', () => {
    const random = rng(1);
    for (let i = 0; i < 400; i++) samePair(randomString(random, ASCII, 30), randomString(random, ASCII, 30));
  });

  it('small alphabets, so bigrams repeat (300 pairs)', () => {
    const random = rng(2);
    for (let i = 0; i < 300; i++) {
      const alphabet = pick(random, [['a', 'b'], ['a', 'b', 'c'], ['a', ' ', 'A'], ['x', 'y', 'z', ' ']]);
      samePair(randomString(random, alphabet, 16), randomString(random, alphabet, 16));
    }
  });

  it('words and small typos (300 pairs)', () => {
    const random = rng(3);
    for (let i = 0; i < 300; i++) {
      const word = pick(random, WORDS);
      samePair(word, random() < 0.5 ? mutate(random, word) : pick(random, WORDS));
    }
  });

  it('sentences (200 pairs)', () => {
    const random = rng(4);
    for (let i = 0; i < 200; i++) {
      const s = sentence(random);
      samePair(s, random() < 0.5 ? mutate(random, s) : sentence(random));
    }
  });

  it('empty strings, single characters and whitespace only', () => {
    const small = ['', 'a', 'A', 'b', 'ab', 'ba', 'aa', '1', '😀', 'é', ...WHITESPACE, ' a', 'a ', ' a ', 'a b', '\ta\nb\r'];
    for (const a of small) for (const b of small) samePair(a, b);
  });

  it('unicode, emoji and lone surrogates (400 pairs)', () => {
    const random = rng(5);
    const alphabet = [...UNICODE, 'a', 'b', ' '];
    for (let i = 0; i < 400; i++) samePair(randomString(random, alphabet, 10), randomString(random, alphabet, 10));
    for (const a of UNICODE) for (const b of UNICODE) samePair(a + a, a + b);
  });

  it('random UTF-16 code units (200 pairs)', () => {
    const random = rng(6);
    const unit = () => String.fromCharCode(Math.floor(random() * 0x10000));
    for (let i = 0; i < 200; i++) {
      const a = Array.from({ length: Math.floor(random() * 20) }, unit).join('');
      const b = random() < 0.5 ? a.slice(1) + unit() : Array.from({ length: Math.floor(random() * 20) }, unit).join('');
      samePair(a, b);
    }
  });

  it('very long strings (20 pairs, up to 20,000 characters)', () => {
    const random = rng(7);
    for (let i = 0; i < 20; i++) {
      const a = randomString(random, i % 2 ? ASCII : ['a', 'b', 'c', ' '], 20000);
      samePair(a, mutate(random, a));
    }
    samePair('a'.repeat(50000), 'a'.repeat(49999) + 'b');
  });

  it('String objects work the same way', () => {
    const a = new String('abc') as unknown as string;
    expect(compareTwoStrings(a, 'abd')).toBe(original.compareTwoStrings(a, 'abd'));
  });

  it(`checked more than 1,000 pairs`, () => {
    expect(checked).toBeGreaterThan(1000);
  });
});

describe('findBestMatch matches string-similarity exactly', () => {
  it('README example of string-similarity', () => {
    const result = findBestMatch('healed', ['edward', 'sealed', 'theatre']);
    expect(result).toEqual({
      ratings: [
        { target: 'edward', rating: 0.2 },
        { target: 'sealed', rating: 0.8 },
        { target: 'theatre', rating: 0.36363636363636365 },
      ],
      bestMatch: { target: 'sealed', rating: 0.8 },
      bestMatchIndex: 1,
    });
  });

  it('random lists (300 lists)', () => {
    const random = rng(8);
    for (let i = 0; i < 300; i++) {
      const pool = i % 3 === 0 ? () => randomString(random, ASCII, 8) : i % 3 === 1 ? () => pick(random, WORDS) : () => sentence(random);
      const targets = Array.from({ length: 1 + Math.floor(random() * 10) }, pool);
      sameBest(pool(), targets);
    }
  });

  it('ties keep the first best match, all-zero lists pick index 0', () => {
    sameBest('abc', ['abd', 'abd', 'abc', 'abc']);
    sameBest('zzz', ['abc', 'def']);
    sameBest('', ['', 'a', '']);
    sameBest('a', ['b', 'a', 'a']);
  });

  it('throws the same errors for bad arguments', () => {
    const cases: [unknown, unknown][] = [
      [1, ['a']],
      [undefined, ['a']],
      [null, ['a']],
      ['a', undefined],
      ['a', 'abc'],
      ['a', []],
      ['a', [1]],
      ['a', ['b', {}]],
      ['a', [new String('a')]],
      [new String('a'), ['a']],
      // string-similarity's check lets falsy non-strings through, then fails with a TypeError.
      ['a', [null]],
      ['a', ['b', undefined]],
      ['a', [0]],
      ['a', ['b', , 'c']], // eslint-disable-line no-sparse-arrays
    ];
    for (const [main, targets] of cases) {
      let ours: unknown;
      let theirs: unknown;
      try {
        findBestMatch(main as string, targets as string[]);
      } catch (e) {
        ours = e;
      }
      try {
        original.findBestMatch(main, targets);
      } catch (e) {
        theirs = e;
      }
      expect(theirs, JSON.stringify([main, targets])).toBeInstanceOf(Error);
      expect((ours as Error).constructor).toBe((theirs as Error).constructor);
      expect((ours as Error).message).toBe((theirs as Error).message);
    }
    expect(() => findBestMatch(1 as unknown as string, ['a'])).toThrow(
      'Bad arguments: First argument should be a string, second should be an array of strings',
    );
  });

  it('compareTwoStrings throws the same TypeError for non-strings', () => {
    const bad: [unknown, unknown][] = [[null, 'a'], ['a', null], [undefined, 'a'], [1, 'a'], ['a', 2], [{}, 'a'], [['a'], 'a']];
    for (const [a, b] of bad) {
      let ours: unknown;
      let theirs: unknown;
      try {
        compareTwoStrings(a as string, b as string);
      } catch (e) {
        ours = e;
      }
      try {
        original.compareTwoStrings(a, b);
      } catch (e) {
        theirs = e;
      }
      expect(ours).toBeInstanceOf(TypeError);
      expect((ours as Error).message).toBe((theirs as Error).message);
    }
  });
});

describe('default export', () => {
  it('is an object with the two string-similarity functions', () => {
    expect(Object.keys(stringSimilarity).sort()).toEqual(['compareTwoStrings', 'findBestMatch']);
    expect(stringSimilarity.compareTwoStrings('healed', 'sealed')).toBe(0.8);
    expect(stringSimilarity.findBestMatch('a', ['a']).bestMatchIndex).toBe(0);
  });
});

describe('similarity() can reproduce compareTwoStrings', () => {
  it('with caseSensitive, ignoreWhitespace and graphemes: false (500 pairs)', () => {
    const random = rng(9);
    const alphabet = [...ASCII, ...UNICODE];
    const options = { caseSensitive: true, ignoreWhitespace: true, graphemes: false };
    for (let i = 0; i < 500; i++) {
      const a = randomString(random, alphabet, 20).normalize('NFC');
      const b = (random() < 0.5 ? mutate(random, a) : randomString(random, alphabet, 20)).normalize('NFC');
      expect(Object.is(similarity(a, b, options), original.compareTwoStrings(a, b))).toBe(true);
    }
  });
});
