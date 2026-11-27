/**
 * similarly: compare how similar two strings are and find the best match in a list.
 * A drop-in replacement for the deprecated string-similarity, with more algorithms.
 *
 *   compareTwoStrings('healed', 'sealed')                    // 0.8
 *   similarity('MARTHA', 'MARHTA', { algorithm: 'jaroWinkler' }) // 0.961...
 *   bestMatch('appel', ['apple', 'maple', 'banana'])?.item   // 'apple'
 *   distance('kitten', 'sitting')                            // 3
 */
import { compareTwoStrings, findBestMatch } from './compat';

export { compareTwoStrings, findBestMatch, type BestMatch, type Rating } from './compat';
export {
  similarity,
  distance,
  algorithms,
  type Algorithm,
  type DistanceAlgorithm,
  type SimilarityOptions,
  type DistanceOptions,
} from './similarity';
export { rank, bestMatch, type Match, type MatchOptions, type KeyName } from './match';
export { normalize, graphemes, type NormalizeOptions } from './text';

/**
 * The same object that string-similarity exports, so
 * `import stringSimilarity from 'similarly'` and
 * `const stringSimilarity = require('similarly')` keep working.
 */
const stringSimilarity: {
  compareTwoStrings: typeof compareTwoStrings;
  findBestMatch: typeof findBestMatch;
} = { compareTwoStrings, findBestMatch };

export default stringSimilarity;
