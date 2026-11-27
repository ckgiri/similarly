// Quick benchmark, not a test. Build first (npx tsup), then: node bench/benchmark.mjs
// Times 10,000 string pairs with string-similarity and with similarly.
import { createRequire } from 'node:module';
import { compareTwoStrings, distance, similarity } from '../dist/index.js';

const require = createRequire(import.meta.url);
const original = require('string-similarity');

let seed = 42;
const random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const letters = 'abcdefghijklmnopqrstuvwxyz     ';
const word = (min, max) => {
  const n = min + Math.floor(random() * (max - min + 1));
  let s = '';
  for (let i = 0; i < n; i++) s += letters[Math.floor(random() * letters.length)];
  return s;
};

function makePairs(min, max) {
  return Array.from({ length: 10000 }, () => {
    const a = word(min, max);
    // Half the pairs are near-duplicates, half are unrelated.
    const b = random() < 0.5 ? a.slice(0, -2) + word(1, 3) : word(min, max);
    return [a, b];
  });
}

function time(fn, pairs) {
  let sink = 0;
  for (const [a, b] of pairs.slice(0, 500)) sink += fn(a, b); // warm up
  const runs = [];
  for (let r = 0; r < 7; r++) {
    const start = process.hrtime.bigint();
    for (const [a, b] of pairs) sink += fn(a, b);
    runs.push(Number(process.hrtime.bigint() - start) / 1e6);
  }
  runs.sort((x, y) => x - y);
  if (Number.isNaN(sink)) throw new Error('unreachable');
  return runs[3].toFixed(1);
}

const cases = [
  ['string-similarity compareTwoStrings', (a, b) => original.compareTwoStrings(a, b)],
  ['similarly compareTwoStrings', (a, b) => compareTwoStrings(a, b)],
  ['similarly similarity (dice, defaults)', (a, b) => similarity(a, b)],
  ['similarly distance (levenshtein, defaults)', (a, b) => distance(a, b)],
  ['similarly distance (levenshtein, caseSensitive, graphemes: false)', (a, b) => distance(a, b, { caseSensitive: true, graphemes: false })],
  ['similarly distance (levenshtein, maxDistance: 2)', (a, b) => distance(a, b, { maxDistance: 2 })],
];

console.log(`Node ${process.version}. Median of 7 runs, milliseconds for 10,000 pairs.\n`);
for (const [label, min, max] of [['Short words (5 to 12 chars)', 5, 12], ['Sentences (40 to 120 chars)', 40, 120]]) {
  const pairs = makePairs(min, max);
  console.log(label);
  for (const [name, fn] of cases) console.log(`  ${name.padEnd(66)} ${time(fn, pairs).padStart(8)} ms`);
  console.log();
}
