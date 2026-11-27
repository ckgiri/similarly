import { afterEach, describe, expect, it, vi } from 'vitest';
import { bestMatch, distance, graphemes, normalize, similarity } from '../src/index';
import { resetSegmenter, splitGraphemesFallback } from '../src/text';

describe('normalize()', () => {
  it('lowercases by default and keeps everything else', () => {
    expect(normalize('Hello, World!')).toBe('hello, world!');
    expect(normalize('Hello, World!', { caseSensitive: true })).toBe('Hello, World!');
  });

  it('ignoreWhitespace removes every kind of whitespace', () => {
    expect(normalize(' a\tb\nc d　e ', { ignoreWhitespace: true })).toBe('abcde');
  });

  it('ignorePunctuation removes Unicode punctuation but keeps symbols and emoji', () => {
    expect(normalize("It's a well-known (fact)!", { ignorePunctuation: true })).toBe('its a wellknown fact');
    expect(normalize('नमस्ते। धन्यवाद॥', { ignorePunctuation: true })).toBe('नमस्ते धन्यवाद');
    expect(normalize('5 + 3 = 8 € 👍', { ignorePunctuation: true })).toBe('5 + 3 = 8 € 👍');
  });

  it('ignoreAccents removes accent marks', () => {
    expect(normalize('Crème Brûlée', { ignoreAccents: true })).toBe('creme brulee');
    expect(normalize('São Paulo, Zürich, Ångström', { ignoreAccents: true })).toBe('sao paulo, zurich, angstrom');
    expect(normalize('ﬁne', { ignoreAccents: true })).toBe('fine'); // NFKD splits the ligature
    expect(normalize('ø ß æ', { ignoreAccents: true })).toBe('ø ß æ'); // letters, not accents
  });

  it('ignoreAccents keeps vowel signs in Indian scripts', () => {
    expect(normalize('नमस्ते', { ignoreAccents: true })).toBe('नमस्ते');
    expect(normalize('தமிழ்', { ignoreAccents: true })).toBe('தமிழ்');
    expect(normalize('क़लम', { ignoreAccents: true })).toBe('क़लम'.normalize('NFC'));
  });

  it('puts text in NFC form, so both ways of typing é match', () => {
    expect(normalize('é')).toBe('é');
    expect(similarity('café', 'café')).toBe(1);
    expect(distance('café', 'café')).toBe(0);
  });

  it('options work together in similarity()', () => {
    expect(similarity('Crème Brûlée!', 'creme brulee', { ignoreAccents: true, ignorePunctuation: true })).toBe(1);
    expect(similarity('New  York', 'newyork', { ignoreWhitespace: true })).toBe(1);
    expect(similarity('ABC', 'abc')).toBe(1);
    expect(similarity('ABC', 'abc', { caseSensitive: true })).toBe(0);
  });

  it('rejects non-strings', () => {
    expect(() => normalize(1 as unknown as string)).toThrow('similarly: text must be a string, got a number');
  });
});

describe('graphemes', () => {
  it('keeps emoji in one piece', () => {
    expect(graphemes('👍🏽👨‍👩‍👧🇮🇳❤️')).toEqual(['👍🏽', '👨‍👩‍👧', '🇮🇳', '❤️']);
    expect(graphemes('a\r\nb')).toEqual(['a', '\r\n', 'b']);
    expect(graphemes('')).toEqual([]);
  });

  it('keeps Hindi and Tamil letters with their vowel signs', () => {
    expect(graphemes('नमस्ते')).toEqual(['न', 'म', 'स्ते']);
    expect(graphemes('हिन्दी')).toEqual(['हि', 'न्दी']);
    expect(graphemes('தமிழ்')).toEqual(['த', 'மி', 'ழ்']);
    for (const g of graphemes('नमस्ते दुनिया வணக்கம் உலகம்')) expect(g).not.toMatch(/^\p{M}/u);
  });

  it('emoji count as one character in every algorithm', () => {
    expect(distance('👍', '👍🏽')).toBe(1);
    expect(distance('👍', '👍🏽', { graphemes: false })).toBe(2);
    expect(distance('🇮🇳', '🇮🇹')).toBe(1);
    expect(similarity('👍🏽 nice', '👍🏿 nice', { algorithm: 'hamming' })).toBeCloseTo(5 / 6, 12);
    expect(similarity('🇮🇳🇮🇳', '🇮🇳🇮🇳', { algorithm: 'jaro' })).toBe(1);
  });

  it('Hindi and Tamil words compare by syllable', () => {
    // नमस्ते vs नमस्कार: न म स्ते / न म स्का र
    expect(distance('नमस्ते', 'नमस्कार')).toBe(2);
    expect(distance('नमस्ते', 'नमस्कार', { graphemes: false })).toBe(3);
    expect(similarity('नमस्ते', 'नमस्ते')).toBe(1);
    // A changed vowel sign is one edit, not a broken half-letter.
    expect(distance('किताब', 'कीताब')).toBe(1);
    expect(distance('வணக்கம்', 'வணக்கம')).toBe(1);
    expect(similarity('தமிழ்நாடு', 'தமிழ் நாடு', { ignoreWhitespace: true })).toBe(1);
    expect(bestMatch('नई दिल्ली', ['मुंबई', 'दिल्ली', 'कोलकाता'])?.item).toBe('दिल्ली');
    // A change inside one syllable changes the whole grapheme. Code units give a finer score.
    expect(distance('दिल्ल', 'दिल्ली')).toBe(1);
    expect(similarity('दिल्ल', 'दिल्ली', { algorithm: 'levenshtein' })).toBe(0.5);
    expect(similarity('दिल्ल', 'दिल्ली', { algorithm: 'levenshtein', graphemes: false })).toBeCloseTo(5 / 6, 12);
    expect(bestMatch('சென்னை', ['மதுரை', 'சென்னை', 'கோவை'])?.index).toBe(1);
  });
});

describe('fallback without Intl.Segmenter', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetSegmenter();
  });

  const samples = [
    'नमस्ते', 'हिन्दी', 'क्षत्रिय', 'दुनिया', 'தமிழ்', 'வணக்கம்', 'বাংলা', 'ગુજરાતી', 'తెలుగు', 'മലയാളം',
    '👍🏽', '👨‍👩‍👧', '🇮🇳🇮🇹', '❤️', 'é', 'a\r\nb', 'plain text', '🏳️‍🌈',
  ];

  it('gives the same pieces as Intl.Segmenter for common text', () => {
    for (const s of samples) expect(splitGraphemesFallback(s), s).toEqual(graphemes(s));
  });

  it('is used when Intl.Segmenter is missing', () => {
    vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined });
    resetSegmenter();
    expect(graphemes('नमस्ते 👍🏽')).toEqual(['न', 'म', 'स्ते', ' ', '👍🏽']);
    expect(distance('👍', '👍🏽')).toBe(1);
  });
});
