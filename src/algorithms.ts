// Algorithms work on Int32Array "units": one number per character (see text.ts).

type Units = Int32Array;

/** @internal True when both arrays hold the same numbers. */
export function sameUnits(a: Units, b: Units): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Levenshtein
// ---------------------------------------------------------------------------

/**
 * @internal Levenshtein distance. When the distance is above `max`, returns `max + 1`.
 * Uses the bit-parallel method (32 characters per step) and, when `max` is set,
 * a single-row table that stops as soon as the answer is known to be above `max`.
 */
export function levenshteinDistance(a: Units, b: Units, max = Infinity): number {
  // Keep `a` as the shorter one.
  if (a.length > b.length) {
    const t = a;
    a = b;
    b = t;
  }
  let la = a.length;
  let lb = b.length;
  if (lb - la > max) return max + 1;

  // Skip the common start and end: they never add to the distance.
  let start = 0;
  while (start < la && a[start] === b[start]) start++;
  while (la > start && a[la - 1] === b[lb - 1]) {
    la--;
    lb--;
  }
  la -= start;
  lb -= start;
  if (la === 0) return lb > max ? max + 1 : lb;

  // A small limit: banded table with early exit (work grows with the limit).
  // Otherwise: bit-parallel (work grows with the length / 32). Measured crossover.
  const d =
    2 * max + 1 < Math.ceil(la / 32) * 4 ? levenshteinRow(a, b, start, la, lb, max) : levenshteinBits(a, b, start, la, lb, max);
  return d > max ? max + 1 : d;
}

let row = new Uint32Array(64);

/**
 * @internal Classic dynamic programming with one row in a typed array. With a
 * finite `max`, only the band of cells within `max` of the diagonal is filled,
 * and it stops as soon as every cell in a row is above `max`.
 * Compares a[start, start + la) with b[start, start + lb), la <= lb.
 */
export function levenshteinRow(a: Units, b: Units, start: number, la: number, lb: number, max: number): number {
  if (la === 0) return lb;
  if (row.length < la + 1) row = new Uint32Array(Math.max(la + 1, row.length * 2));
  const r = row;
  for (let i = 0; i <= la; i++) r[i] = i;

  // Only cells within `max` of the diagonal can hold a value of `max` or less.
  // Cells outside that band are never written, so they keep a value above `max`.
  const band = max; // may be Infinity: then every cell is filled
  for (let j = 1; j <= lb; j++) {
    const bj = b[start + j - 1];
    const lo = j - band > 1 ? j - band : 1;
    const hi = j + band < la ? j + band : la;
    let diagonal: number; // r[i - 1] from the previous row
    let left: number; // r[i - 1] in this row
    if (lo === 1) {
      diagonal = j - 1;
      left = j;
      r[0] = j;
    } else {
      diagonal = r[lo - 1] as number;
      left = max + 1;
    }
    let rowMin = left;
    for (let i = lo; i <= hi; i++) {
      const above = r[i] as number;
      let value = a[start + i - 1] === bj ? diagonal : diagonal + 1;
      if (above + 1 < value) value = above + 1;
      if (left + 1 < value) value = left + 1;
      r[i] = value;
      diagonal = above;
      left = value;
      if (value < rowMin) rowMin = value;
    }
    // Values never shrink from one row to the next, so we can stop early.
    if (rowMin > max) return max + 1;
  }
  return r[la] as number;
}

// Bit masks of where each character appears in the current 32-character block.
const peq = new Int32Array(0x10000);
const peqLarge = new Map<number, number>();
let deltas = new Int8Array(64);

/**
 * @internal Bit-parallel Levenshtein distance (Myers 1999, in the form given by
 * Hyyrö 2001), handling `a` in blocks of 32 characters.
 * Compares a[start, start + la) with b[start, start + lb), la <= lb.
 */
export function levenshteinBits(a: Units, b: Units, start: number, la: number, lb: number, max: number): number {
  if (la === 0) return lb;
  // deltas[j]: D[row][j + 1] - D[row][j] along the bottom of the previous block (+1 at the top).
  if (deltas.length < lb) deltas = new Int8Array(Math.max(lb, deltas.length * 2));
  const h = deltas;
  h.fill(1, 0, lb);
  let score = 0;

  for (let top = 0; top < la; top += 32) {
    const width = Math.min(32, la - top);
    const last = 1 << (width - 1);
    for (let k = 0; k < width; k++) {
      const c = a[start + top + k] as number;
      if (c < 0x10000) peq[c] = (peq[c] as number) | (1 << k);
      else peqLarge.set(c, (peqLarge.get(c) ?? 0) | (1 << k));
    }

    let pv = -1;
    let mv = 0;
    score = top + width; // D[top + width][0]
    const single = width === la;
    for (let j = 0; j < lb; j++) {
      const c = b[start + j] as number;
      const eq = c < 0x10000 ? (peq[c] as number) : (peqLarge.get(c) ?? 0);
      const hin = h[j] as number;
      const pb = hin > 0 ? 1 : 0;
      const mb = hin < 0 ? 1 : 0;
      const xv = eq | mv;
      const eqh = eq | mb;
      const xh = (((eqh & pv) + pv) ^ pv) | eqh;
      let ph = mv | ~(xh | pv);
      let mh = pv & xh;
      if (ph & last) {
        h[j] = 1;
        score++;
      } else if (mh & last) {
        h[j] = -1;
        score--;
      } else h[j] = 0;
      ph = (ph << 1) | pb;
      mh = (mh << 1) | mb;
      pv = mh | ~(xv | ph);
      mv = ph & xv;
      // One block only: each later column changes the score by at most 1.
      if (single && score - (lb - j - 1) > max) {
        score = max + 1;
        break;
      }
    }

    for (let k = 0; k < width; k++) {
      const c = a[start + top + k] as number;
      if (c < 0x10000) peq[c] = 0;
      else peqLarge.delete(c);
    }
  }
  return score;
}

// ---------------------------------------------------------------------------
// Damerau-Levenshtein, optimal string alignment (OSA) variant
// ---------------------------------------------------------------------------

/**
 * @internal Optimal string alignment distance: insertions, deletions,
 * substitutions and swaps of two neighbouring characters. A substring is never
 * edited twice, so `ca` to `abc` is 3 (the unrestricted Damerau-Levenshtein
 * distance is 2).
 */
export function osaDistance(a: Units, b: Units, max = Infinity): number {
  if (a.length > b.length) {
    const t = a;
    a = b;
    b = t;
  }
  const la = a.length;
  const lb = b.length;
  if (lb - la > max) return max + 1;
  if (la === 0) return lb > max ? max + 1 : lb;

  // Rows over the shorter string `a`; outer loop over `b`.
  let prev2 = new Uint32Array(la + 1);
  let prev = new Uint32Array(la + 1);
  let cur = new Uint32Array(la + 1);
  for (let i = 0; i <= la; i++) prev[i] = i;

  for (let j = 1; j <= lb; j++) {
    const bj = b[j - 1];
    cur[0] = j;
    let rowMin = j;
    for (let i = 1; i <= la; i++) {
      const ai = a[i - 1];
      let value = (prev[i - 1] as number) + (ai === bj ? 0 : 1);
      const del = (prev[i] as number) + 1;
      const ins = (cur[i - 1] as number) + 1;
      if (del < value) value = del;
      if (ins < value) value = ins;
      if (i > 1 && j > 1 && ai === b[j - 2] && a[i - 2] === bj) {
        const swap = (prev2[i - 2] as number) + 1;
        if (swap < value) value = swap;
      }
      cur[i] = value;
      if (value < rowMin) rowMin = value;
    }
    if (rowMin > max) return max + 1;
    const t = prev2;
    prev2 = prev;
    prev = cur;
    cur = t;
  }
  const result = prev[la] as number;
  return result > max ? max + 1 : result;
}

// ---------------------------------------------------------------------------
// Hamming
// ---------------------------------------------------------------------------

/** @internal Number of positions where the characters differ. Lengths must be equal. */
export function hammingDistance(a: Units, b: Units): number {
  if (a.length !== b.length) {
    throw new RangeError(
      `similarly: hamming needs two strings of the same length, got ${a.length} and ${b.length} characters`,
    );
  }
  let d = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
  return d;
}

// ---------------------------------------------------------------------------
// Longest common subsequence
// ---------------------------------------------------------------------------

/** @internal Length of the longest common subsequence. */
export function lcsLength(a: Units, b: Units): number {
  if (a.length < b.length) {
    const t = a;
    a = b;
    b = t;
  }
  let la = a.length;
  let lb = b.length;
  let start = 0;
  while (start < lb && a[start] === b[start]) start++;
  let common = start;
  while (lb > start && a[la - 1] === b[lb - 1]) {
    la--;
    lb--;
    common++;
  }
  la -= start;
  lb -= start;
  if (lb === 0) return common;

  // r[j] = LCS of a[0..i) and b[0..j), one row over the shorter string `b`.
  const r = new Uint32Array(lb + 1);
  for (let i = 0; i < la; i++) {
    const ai = a[start + i];
    let diagonal = 0;
    for (let j = 0; j < lb; j++) {
      const above = r[j + 1] as number;
      if (ai === b[start + j]) r[j + 1] = diagonal + 1;
      else if ((r[j] as number) > above) r[j + 1] = r[j] as number;
      diagonal = above;
    }
  }
  return common + (r[lb] as number);
}

// ---------------------------------------------------------------------------
// Jaro and Jaro-Winkler
// ---------------------------------------------------------------------------

function compareOrder(a: Units, b: Units): number {
  if (a.length !== b.length) return a.length - b.length;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return (a[i] as number) - (b[i] as number);
  return 0;
}

/** @internal Jaro similarity. */
export function jaro(a: Units, b: Units): number {
  // A fixed order makes the result the same for (a, b) and (b, a).
  if (compareOrder(a, b) > 0) {
    const t = a;
    a = b;
    b = t;
  }
  const la = a.length;
  const lb = b.length;
  if (la === 0 || lb === 0) return la === lb ? 1 : 0;

  const window = Math.max(0, Math.floor(Math.max(la, lb) / 2) - 1);
  const matchedA = new Uint8Array(la);
  const matchedB = new Uint8Array(lb);
  let matches = 0;
  for (let i = 0; i < la; i++) {
    const lo = Math.max(0, i - window);
    const hi = Math.min(lb - 1, i + window);
    for (let j = lo; j <= hi; j++) {
      if (!matchedB[j] && a[i] === b[j]) {
        matchedA[i] = 1;
        matchedB[j] = 1;
        matches++;
        break;
      }
    }
  }
  if (matches === 0) return 0;

  let halfTranspositions = 0;
  let k = 0;
  for (let i = 0; i < la; i++) {
    if (!matchedA[i]) continue;
    while (!matchedB[k]) k++;
    if (a[i] !== b[k]) halfTranspositions++;
    k++;
  }
  // Whole transpositions, rounded down as in Winkler's reference code.
  const t = Math.floor(halfTranspositions / 2);
  return (matches / la + matches / lb + (matches - t) / matches) / 3;
}

/** @internal Jaro-Winkler similarity. */
export function jaroWinkler(a: Units, b: Units, prefixScale: number, maxPrefix: number, boostThreshold: number): number {
  const j = jaro(a, b);
  if (j <= boostThreshold) return j;
  const limit = Math.min(maxPrefix, a.length, b.length);
  let prefix = 0;
  while (prefix < limit && a[prefix] === b[prefix]) prefix++;
  return Math.min(1, j + prefix * prefixScale * (1 - j));
}

// ---------------------------------------------------------------------------
// n-gram measures: Dice, Jaccard, cosine
// ---------------------------------------------------------------------------

const KEY_BASE = 0x200000; // larger than any character number we hand out in practice

function gramKeys(units: Units, n: number, numeric: boolean): (number | string)[] {
  const count = units.length - n + 1;
  const keys: (number | string)[] = new Array(Math.max(0, count));
  for (let i = 0; i < count; i++) {
    if (n === 1) keys[i] = units[i] as number;
    else if (n === 2 && numeric) keys[i] = (units[i] as number) * KEY_BASE + (units[i + 1] as number);
    else {
      let key = String(units[i]);
      for (let k = 1; k < n; k++) key += ',' + units[i + k];
      keys[i] = key;
    }
  }
  return keys;
}

function maxUnit(a: Units): number {
  let m = 0;
  for (let i = 0; i < a.length; i++) if ((a[i] as number) > m) m = a[i] as number;
  return m;
}

function bags(a: Units, b: Units, n: number): [Map<number | string, number>, (number | string)[]] {
  const numeric = n !== 2 || (maxUnit(a) < KEY_BASE && maxUnit(b) < KEY_BASE);
  const bag = new Map<number | string, number>();
  for (const key of gramKeys(a, n, numeric)) bag.set(key, (bag.get(key) ?? 0) + 1);
  return [bag, gramKeys(b, n, numeric)];
}

/** @internal Sørensen-Dice coefficient on character n-grams (counted, like string-similarity). */
export function dice(a: Units, b: Units, n: number): number {
  if (a.length < n || b.length < n) return 0;
  const [bag, keysB] = bags(a, b, n);
  let shared = 0;
  for (const key of keysB) {
    const count = bag.get(key);
    if (count) {
      bag.set(key, count - 1);
      shared++;
    }
  }
  return (2.0 * shared) / (a.length - n + 1 + (b.length - n + 1));
}

/** @internal Jaccard index on character n-grams (counted): shared / all. */
export function jaccard(a: Units, b: Units, n: number): number {
  if (a.length < n || b.length < n) return 0;
  const [bag, keysB] = bags(a, b, n);
  let shared = 0;
  for (const key of keysB) {
    const count = bag.get(key);
    if (count) {
      bag.set(key, count - 1);
      shared++;
    }
  }
  const total = a.length - n + 1 + (b.length - n + 1);
  return shared / (total - shared);
}

/** @internal Cosine similarity of the n-gram count vectors. */
export function cosine(a: Units, b: Units, n: number): number {
  if (a.length < n || b.length < n) return 0;
  const [bagA, keysB] = bags(a, b, n);
  const bagB = new Map<number | string, number>();
  for (const key of keysB) bagB.set(key, (bagB.get(key) ?? 0) + 1);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [key, count] of bagA) {
    normA += count * count;
    const other = bagB.get(key);
    if (other) dot += count * other;
  }
  for (const count of bagB.values()) normB += count * count;
  return Math.min(1, dot / Math.sqrt(normA * normB));
}
