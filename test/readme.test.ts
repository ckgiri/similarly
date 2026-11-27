// Runs the README examples against the built files in dist/.
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const pkgDir = resolve(__dirname, '..');
const require = createRequire(import.meta.url);

// Loaded from dist, typed loosely on purpose: this checks the published files.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let s: any;

beforeAll(async () => {
  if (!existsSync(resolve(pkgDir, 'dist/index.js'))) execSync('npx tsup', { cwd: pkgDir, stdio: 'ignore' });
  s = await import(resolve(pkgDir, 'dist/index.js'));
});

describe('README examples (dist)', () => {
  it('quick start', () => {
    expect(s.similarity('Healed', 'sealed')).toBe(0.8);
    expect(s.similarity('Healed', 'healed')).toBe(1);
    expect(s.bestMatch('appel', ['apple', 'maple', 'banana'])).toEqual({ item: 'apple', target: 'apple', rating: 0.5, index: 0 });
  });

  it('compare two strings', () => {
    expect(s.similarity('Healed', 'sealed')).toBe(0.8);
    expect(s.similarity('Asha Verma', 'Verma Asha')).toBe(0.8888888888888888);
    expect(s.similarity('New Delhi', 'Mumbai')).toBe(0);
    expect(s.compareTwoStrings('healed', 'sealed')).toBe(0.8);
  });

  it('find the best match', () => {
    expect(s.bestMatch('appel', ['apple', 'maple', 'banana'])).toEqual({ item: 'apple', target: 'apple', rating: 0.5, index: 0 });
    expect(s.bestMatch('appel', ['apple', 'maple', 'banana'], { threshold: 0.6 })).toBeUndefined();
  });

  it('rank a list', () => {
    expect(s.rank('appel', ['apple', 'maple', 'apply', 'banana'], { limit: 2 })).toEqual([
      { item: 'apple', target: 'apple', rating: 0.5, index: 0 },
      { item: 'apply', target: 'apply', rating: 0.5, index: 2 },
    ]);
    expect(s.rank('appel', ['apple', 'maple', 'apply', 'banana'], { threshold: 0.3 }).every((m: { rating: number }) => m.rating >= 0.3)).toBe(true);
  });

  it('search objects by a field', () => {
    const people = [
      { id: 1, name: 'Asha Verma', city: 'Pune' },
      { id: 2, name: 'Ravi Menon', city: 'Kochi' },
      { id: 3, name: 'CK', city: 'Chennai' },
    ];
    expect(s.bestMatch('asha varma', people, { key: 'name' })).toEqual({
      item: { id: 1, name: 'Asha Verma', city: 'Pune' },
      target: 'Asha Verma',
      rating: 0.7777777777777778,
      index: 0,
    });
    expect(s.rank('ravi kochi', people, { key: (p: { name: string; city: string }) => `${p.name} ${p.city}`, limit: 1 })).toEqual([
      { item: people[1], target: 'Ravi Menon Kochi', rating: 0.75, index: 1 },
    ]);
  });

  it('choose an algorithm', () => {
    expect(s.similarity('MARTHA', 'MARHTA', { algorithm: 'jaroWinkler' })).toBe(0.9611111111111111);
    expect(s.similarity('kitten', 'sitting', { algorithm: 'levenshtein' })).toBe(0.5714285714285714);
    expect(s.similarity('Asha Verma', 'Verma Asha')).toBe(0.8888888888888888);
    expect(s.similarity('Asha Verma', 'Verma Asha', { algorithm: 'levenshtein' })).toBe(0.19999999999999996);
  });

  it('measure the edit distance', () => {
    expect(s.distance('kitten', 'sitting')).toBe(3);
    expect(s.distance('teh', 'the')).toBe(2);
    expect(s.distance('teh', 'the', { algorithm: 'damerauLevenshtein' })).toBe(1);
    expect(s.distance('karolin', 'kathrin', { algorithm: 'hamming' })).toBe(3);
    expect(s.distance('color', 'colour', { maxDistance: 2 })).toBe(1);
    expect(s.distance('color', 'column', { maxDistance: 2 })).toBe(3);
  });

  it('ignore case, accents and punctuation', () => {
    expect(s.similarity('Crème Brûlée', 'creme brulee')).toBe(0.45454545454545453);
    expect(s.similarity('Crème Brûlée', 'creme brulee', { ignoreAccents: true })).toBe(1);
    expect(s.similarity("Rock 'n' Roll", 'rock n roll', { ignorePunctuation: true })).toBe(1);
    expect(s.similarity('New Delhi', 'NewDelhi', { ignoreWhitespace: true })).toBe(1);
    expect(s.normalize('Crème Brûlée!', { ignoreAccents: true, ignorePunctuation: true })).toBe('creme brulee');
  });

  it('work with emoji and Indian languages', () => {
    expect(s.graphemes('नमस्ते 👍🏽')).toEqual(['न', 'म', 'स्ते', ' ', '👍🏽']);
    expect(s.distance('👍', '👍🏽')).toBe(1);
    expect(s.distance('👍', '👍🏽', { graphemes: false })).toBe(2);
    expect(s.distance('नमस्ते', 'नमस्कार')).toBe(2);
    expect(s.distance('வணக்கம்', 'வணக்கம')).toBe(1);
    expect(s.bestMatch('சென்னை', ['மதுரை', 'சென்னை', 'கோவை']).item).toBe('சென்னை');
    // "An emoji with a skin tone is four. The Hindi syllable स्ते is four."
    expect('👍🏽'.length).toBe(4);
    expect('स्ते'.length).toBe(4);
  });

  it('API: damerauLevenshtein is the optimal string alignment variant', () => {
    expect(s.distance('ca', 'abc', { algorithm: 'damerauLevenshtein' })).toBe(3);
    expect(() => s.findBestMatch(1, ['a'])).toThrow('Bad arguments: First argument should be a string, second should be an array of strings');
  });

  it('migrating from string-similarity', async () => {
    const stringSimilarity = require(resolve(pkgDir, 'dist/index.cjs'));
    expect(stringSimilarity.compareTwoStrings('healed', 'sealed')).toBe(0.8);
    expect(stringSimilarity.findBestMatch('healed', ['edward', 'sealed', 'theatre']).bestMatch).toEqual({ target: 'sealed', rating: 0.8 });
    expect(s.default.compareTwoStrings).toBe(s.compareTwoStrings);
    expect(s.default.findBestMatch).toBe(s.findBestMatch);
    // The similarity() options that reproduce compareTwoStrings.
    const options = { caseSensitive: true, ignoreWhitespace: true, graphemes: false };
    for (const [a, b] of [['Healed', 'sealed'], ['Olive-green table', 'olive green  table'], ['👍🏽x', '👍🏿x']]) {
      expect(s.similarity(a, b, options)).toBe(s.compareTwoStrings(a, b));
    }
    expect(s.bestMatch('healed', ['edward', 'sealed', 'theatre']).item).toBe(s.findBestMatch('healed', ['edward', 'sealed', 'theatre']).bestMatch.target);
  });
});
