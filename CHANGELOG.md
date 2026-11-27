# Changelog

All notable changes to this package are documented here. This project follows [Semantic Versioning](https://semver.org/).

## 1.0.0 - 2026-11-28

First release.

- Drop-in for the deprecated string-similarity 4: `compareTwoStrings()` and `findBestMatch()` give the same results, return shapes and errors, checked against the real package on more than 1,000 inputs. `require('similarly')` and the default export return `{ compareTwoStrings, findBestMatch }`.
- `similarity(a, b, options)` with nine algorithms: `'dice'` (default), `'levenshtein'`, `'damerauLevenshtein'` (optimal string alignment), `'jaro'`, `'jaroWinkler'`, `'jaccard'`, `'cosine'`, `'lcs'` and `'hamming'`. Every score is from 0 to 1.
- `distance(a, b, options)` for Levenshtein, Damerau-Levenshtein, Hamming and LCS edit distances. Levenshtein is bit-parallel (32 characters per step), and `maxDistance` stops early.
- `rank()` and `bestMatch()` for lists of strings or objects, with `key`, `threshold`, `limit` and `algorithm`. Results are `{ item, target, rating, index }`, sorted and stable.
- Text options: `caseSensitive` (default `false`), `ignoreWhitespace`, `ignorePunctuation`, `ignoreAccents` (NFKD, keeps Indian vowel signs) and `graphemes` (default `true`, uses `Intl.Segmenter`, with a fallback). Emoji, Hindi and Tamil are not split into broken pieces.
- `normalize()` and `graphemes()` helpers, `algorithms` list, and TypeScript types (`Rating` and `BestMatch` match `@types/string-similarity`).
- ESM + CommonJS, zero dependencies. Node.js 20+, browsers, Deno, Bun and edge runtimes.
