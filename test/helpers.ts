import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/** The real string-similarity 4.x package, for parity checks. */
export const original = require('string-similarity') as {
  compareTwoStrings(a: unknown, b: unknown): number;
  findBestMatch(a: unknown, b: unknown): {
    ratings: { target: string; rating: number }[];
    bestMatch: { target: string; rating: number };
    bestMatchIndex: number;
  };
};

/** Small seeded random number generator (mulberry32), so failures can be repeated. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick<T>(random: () => number, list: readonly T[]): T {
  return list[Math.floor(random() * list.length)] as T;
}

export function randomString(random: () => number, alphabet: readonly string[], maxLength: number): string {
  const length = Math.floor(random() * (maxLength + 1));
  let out = '';
  for (let i = 0; i < length; i++) out += pick(random, alphabet);
  return out;
}

export const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));

export const WORDS = [
  'apple', 'apply', 'maple', 'banana', 'bandana', 'healed', 'sealed', 'edward', 'theatre', 'theater',
  'night', 'nacht', 'kitten', 'sitting', 'colour', 'color', 'organise', 'organize', 'mumbai', 'bombay',
  'chennai', 'madras', 'kolkata', 'calcutta', 'bengaluru', 'bangalore', 'asha', 'verma', 'france', 'french',
  'republic', 'kingdom', 'the', 'a', 'of', 'olive', 'oil', 'jar', 'quick', 'brown', 'fox', 'jumps', 'over',
  'lazy', 'dog', 'similar', 'similarly', 'string', 'strings', 'match', 'matches', 'aaaa', 'aaab', 'abab',
];

export const UNICODE = [
  'é', 'é', 'ü', 'ß', 'ø', 'Å', 'ﬁ', 'ç', 'ñ', 'नमस्ते', 'हिन्दी', 'क्षत्रिय', 'தமிழ்', 'வணக்கம்',
  '中文', '日本語', '한국어', 'Ελληνικά', 'Русский', 'العربية', '😀', '👍🏽', '👨‍👩‍👧', '🇮🇳', '❤️', '‍',
  '\ud83d', '\ude00', '\u0000', '\t', '\n', '\r\n', ' ', ' ', '﻿', '　',
];

export const WHITESPACE = [' ', '  ', '\t', '\n', '\r\n', ' ', ' ', '﻿', '　', ' ', ' \t\n '];
