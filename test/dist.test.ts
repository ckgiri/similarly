// Checks the built files in dist/ with import and require.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { original } from './helpers';

const pkgDir = resolve(__dirname, '..');
const require = createRequire(import.meta.url);

beforeAll(() => {
  if (!existsSync(resolve(pkgDir, 'dist/index.js'))) execSync('npx tsup', { cwd: pkgDir, stdio: 'ignore' });
});

const NAMED = ['algorithms', 'bestMatch', 'compareTwoStrings', 'distance', 'findBestMatch', 'graphemes', 'normalize', 'rank', 'similarity'];

describe('built files', () => {
  it('import gives the named exports and a string-similarity style default', async () => {
    const path = resolve(pkgDir, 'dist/index.js');
    const esm = await import(path);
    expect(Object.keys(esm).sort()).toEqual([...NAMED, 'default'].sort());
    expect(Object.keys(esm.default).sort()).toEqual(['compareTwoStrings', 'findBestMatch']);
    expect(esm.default.compareTwoStrings).toBe(esm.compareTwoStrings);
    expect(esm.similarity('MARTHA', 'MARHTA', { algorithm: 'jaroWinkler' })).toBeCloseTo(0.961111, 6);
  });

  it("require('similarly') works like require('string-similarity')", () => {
    const cjs = require(resolve(pkgDir, 'dist/index.cjs'));
    expect(typeof cjs.compareTwoStrings).toBe('function');
    expect(typeof cjs.findBestMatch).toBe('function');
    expect(cjs.compareTwoStrings('healed', 'sealed')).toBe(0.8);
    expect(cjs.findBestMatch('healed', ['edward', 'sealed', 'theatre'])).toEqual(
      original.findBestMatch('healed', ['edward', 'sealed', 'theatre']),
    );
    for (const name of NAMED) expect(typeof cjs[name], name).not.toBe('undefined');
    expect(cjs.default).toBe(cjs);
    expect(cjs.distance('kitten', 'sitting')).toBe(3);
  });

  it('the package.json exports point at files that exist', () => {
    const pkg = JSON.parse(readFileSync(resolve(pkgDir, 'package.json'), 'utf8'));
    for (const target of [pkg.main, pkg.module, pkg.types, pkg.exports['.'].import.default, pkg.exports['.'].require.types]) {
      expect(existsSync(resolve(pkgDir, target)), target).toBe(true);
    }
    expect(pkg.dependencies).toBeUndefined();
  });

  it('the ES module has no imports, so it loads straight from a CDN', () => {
    const code = readFileSync(resolve(pkgDir, 'dist/index.js'), 'utf8');
    expect(code).not.toMatch(/\bimport\s*[\s{*"']|require\(/);
  });

  it('dist gives the same results as string-similarity', () => {
    const cjs = require(resolve(pkgDir, 'dist/index.cjs'));
    const samples = ['', ' ', 'a', 'ab', 'healed', 'sealed', 'Olive-green table', 'नमस्ते', '👍🏽👍', 'aaaa', 'abab ab'];
    for (const a of samples) for (const b of samples) expect(Object.is(cjs.compareTwoStrings(a, b), original.compareTwoStrings(a, b))).toBe(true);
    expect(() => cjs.findBestMatch('a', [])).toThrow('Bad arguments');
    expect(() => cjs.compareTwoStrings(null, 'a')).toThrow(TypeError);
  });
});
