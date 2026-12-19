(function (root) {
'use strict';

const VOWELS = 'aeiou';
const CONSONANTS = 'bcdfghjklmnpqrstvwxyz';
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
// Repetition gives common sounds more weight. A token never changes width.
const ONSETS = 'br br bl cl cr dr fl fr gl gr pl pr sh sh sk sl sn sp st st sw th tr tr wh'.split(' ');
const NUCLEI = 'ai ai ea ea ee oo ou'.split(' ');
const CODAS = 'ck ck ch ld ll ll lt nd nd ng nk nt rd rk rn rt sh ss st th'.split(' ');
const MEDIALS = (
  'll ll ll nn nn rr tt ss dd mm nd nd nd nt nt ng nc nk ns ld ld lt lk lv lm ls lb ' +
  'rd rd rt rt rn rn rm rs rs rv rl rl rk rc rb rg mp mb ft st st sp sk sh ch th ck'
).split(' ');
const SOUNDS = {
  B: 'bbbbccccdddddffggghhhjjkkkllllmmmmmnnnppprrrrsssssttttvvwwwz',
  C: ONSETS,
  V: 'aaaaaeeeeeiiioooou',
  D: NUCLEI,
  M: 'bbccdddffggkllllllmmmnnnnnpprrrrrrssssttttvvvwxz',
  K: MEDIALS,
  E: 'aaaeeeeeeiiiioooou',
  A: 'aaaaaeeeeeeeeeioo',
  F: 'ddgkklllllmmmnnnnnnnnnprrrrrssssttttxy',
  T: CODAS,
  L: 'llnnrrr',
  R: 'an an en en en in in on on er er ar or el el al is ey es us'.split(' '),
  J: 'ton son ley len lin lan don den ter man wen ton son ler ten ney ren ric ven win'.split(' '),
  H: 'ell ett ing ard and end ann ett ack all ick old ord ine ane ore ace ena ina ora ona est ish ice ent ant ers ens'.split(' '),
  W: 'wick land ford well wood more bury ward berg dale burn mond port vale'.split(' '),
  // Full alphabet for initials and short handles; q only as qu in words.
  I: LETTERS,
  S: CONSONANTS.replace('q', '') + 'bddhkkllmmmnnnrrrssttww',
  U: ['qu']
};
// Each pattern spends the entire letter budget, including the final syllable.
const PATTERNS = [
  null, ['I'], ['SV', 'SV', 'SV', 'SV', 'SV', 'VS', 'VS', 'VS', 'D', 'U'],
  ['BVF', 'BVF', 'BVF', 'BR', 'BR', 'BD', 'VMA', 'CV', 'VT'],
  ['BVMA', 'BVMA', 'BVMA', 'BVMA', 'CVF', 'BVT', 'BDF', 'VMR', 'VKA', 'BH'],
  ['BVMR', 'BVMR', 'BVMR', 'BVMEF', 'BVKA', 'BVKA', 'CVMA', 'BDMA', 'VKR', 'CVT', 'BVJ'],
  ['BVKR', 'BVKR', 'BVKR', 'BVLJ', 'CVMR', 'BDMR', 'BVMH', 'BVMEMA', 'CVKA', 'VKEMA', 'BVKR', 'BVLJ'],
  ['CVKR', 'BDKR', 'BVKH', 'BVLW', 'BVKEMA', 'BVMEMR', 'BVMEMR', 'VKEMR', 'BVMEJ', 'BVLW', 'CVLJ'],
  ['BVKEMR', 'BVKEMR', 'BVMEKR', 'BVMEKR', 'CVKEMA', 'CVMEMR', 'BDMEMR',
    'BVMEMH', 'VMEKEMA', 'BVMEMEMA', 'BVMEW', 'BVKEJ', 'BVMELJ', 'BVKEMEF', 'BVMEKEF',
    'BVMEMET', 'BVMELJ', 'CVMEMR', 'BVKEMR', 'BVMEKR', 'BVMEMH', 'BVKEMEF', 'BVMEKEF'],
  ['BVKEKR', 'CVKEMR', 'BDKEMR', 'CVMEKR', 'BVKEMH', 'BVMEKEMA', 'BVMEKH', 'VKEKEMA', 'BVKELJ', 'BVMELW']
];
// In a fused handle use a short cadence on each side of the invisible split.
const FUSED_STEMS = {
  5: ['BVMR', 'BVMR', 'BVKA', 'BVJ'],
  6: ['BVKR', 'BVKR', 'BVMH', 'BVLJ'],
  7: ['BVMEJ', 'CVKR', 'BVLW', 'BVKH'],
  8: ['BVMELJ', 'BVKEMR', 'BVMEKR']
};
const FUSED_ENDINGS = {
  5: ['BVJ', 'BVMR'],
  6: ['BVLJ', 'BVKR'],
  7: ['BVLW', 'BVLW', 'BVMEJ'],
  8: ['BVMELJ', 'BVMEW']
};
const FUSED_SOUNDS = {
  ...SOUNDS,
  B: 'bbccdddffghkkllmmmnnprrrssstttvww',
  V: 'aaaaeeeeiiiooo',
  M: 'ddklllmmnnnrrrsstv',
  R: 'an en in on er el ey'.split(' '),
  K: 'll nn tt nd nt ld rd rt rn rm rs rv rl rk st'.split(' '),
  J: 'ton son ley den win man'.split(' '),
  W: 'wick land ford well wood more ward dale burn'.split(' ')
};
const JOINTS = new Set([
  ...MEDIALS, ...ONSETS, ...CODAS, 'nw', 'nh', 'lw', 'rw', 'rh', 'nv', 'nb', 'nl', 'nf', 'lf', 'rf', 'nm', 'dw', 'dm'
]);
const STYLES = ['lower', 'camel', 'kebab', 'snake', 'pascal'];
const FORBIDDEN = [
  'asshole', 'anal', 'anus', 'bastard', 'bitch', 'blowjob', 'bollock',
  'boner', 'clit', 'cock', 'cunt', 'dick', 'dildo', 'fag', 'fuck', 'hitler',
  'nazi', 'nigg', 'penis', 'porn', 'pussy', 'rape', 'retard', 'sex', 'shit',
  'slut', 'vagina', 'whore', 'xxx'
];

function readLength(options, key, fallback) {
  const value = options[key];
  if (value === undefined) return fallback;
  if (typeof value !== 'number') throw new TypeError(`"${key}" must be a number`);
  if (!Number.isInteger(value) || value < 1 || value > 64) {
    throw new RangeError(`"${key}" must be an integer between 1 and 64`);
  }
  return value;
}

function readEnum(options, key, allowed) {
  const value = options[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new TypeError(`"${key}" must be a string`);
  if (!allowed.includes(value)) throw new RangeError(`"${key}" must be one of ${allowed.join(', ')}`);
  return value;
}

function readWordCount(options) {
  const value = options.wordCount;
  if (value === undefined) return undefined;
  if (typeof value !== 'number') throw new TypeError('"wordCount" must be a number');
  if (!Number.isInteger(value) || (value !== 1 && value !== 2)) {
    throw new RangeError('"wordCount" must be 1 or 2');
  }
  return value;
}

function readDigits(value) {
  if (value === undefined || value === false) return { countMin: 0, countMax: 0, position: 'end' };
  if (value === true) return { countMin: 1, countMax: 2, position: 'end' };
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('"digits" must be a boolean or an object');
  }
  const known = ['countMin', 'countMax', 'position'];
  for (const key of Object.keys(value)) {
    if (!known.includes(key)) throw new TypeError(`Unknown digits option "${key}"`);
  }
  if (value.countMin === undefined || value.countMax === undefined || value.position === undefined) {
    throw new TypeError('"digits" requires countMin, countMax and position');
  }
  if (typeof value.countMin !== 'number' || typeof value.countMax !== 'number') {
    throw new TypeError('"digits.countMin" and "digits.countMax" must be numbers');
  }
  if (typeof value.position !== 'string') throw new TypeError('"digits.position" must be a string');
  const { countMin, countMax, position } = value;
  if (!Number.isInteger(countMin) || !Number.isInteger(countMax) || countMin < 0 || countMax > 63 || countMin > countMax) {
    throw new RangeError('"digits" bounds must be integers with 0 <= countMin <= countMax <= 63');
  }
  if (!['start', 'end', 'any'].includes(position)) {
    throw new RangeError('"digits.position" must be start, end or any');
  }
  return { countMin, countMax, position };
}

function readSeed(value) {
  if (value === undefined) return undefined;
  if (typeof value === 'string') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new RangeError('"seed" must be finite');
    return value;
  }
  throw new TypeError('"seed" must be a string or finite number');
}

function readCount(value) {
  if (value === undefined) return undefined;
  if (typeof value !== 'number') throw new TypeError('"count" must be a number');
  if (!Number.isInteger(value) || value < 1 || value > 0xFFFFFFFF) {
    throw new RangeError('"count" must be a positive integer not exceeding 2^32 - 1');
  }
  return value;
}

function normalizeOptions(options) {
  if (options === undefined) options = {};
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('options must be an object');
  }
  const known = ['minLength', 'maxLength', 'style', 'wordCount', 'digits', 'seed', 'count'];
  for (const key of Object.keys(options)) {
    if (!known.includes(key)) throw new TypeError(`Unknown option "${key}"`);
  }
  const minLength = readLength(options, 'minLength', 4);
  const maxLength = readLength(options, 'maxLength', 16);
  if (minLength > maxLength) throw new RangeError('minLength must not exceed maxLength');
  return {
    minLength,
    maxLength,
    style: readEnum(options, 'style', STYLES),
    wordCount: readWordCount(options),
    digits: readDigits(options.digits),
    seed: readSeed(options.seed),
    count: readCount(options.count)
  };
}

function makeRandom(seed) {
  if (seed === undefined) return Math.random;
  let state = 2166136261;
  const text = (typeof seed === 'number' ? 'n:' : 's:') + String(seed);
  for (let i = 0; i < text.length; i++) {
    state ^= text.charCodeAt(i);
    state = Math.imul(state, 16777619);
  }
  state >>>= 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(random, n) {
  return Math.floor(random() * n);
}

function pick(items, random) {
  return items[randInt(random, items.length)];
}

function buildWord(length, random, fused) {
  let word = '';
  const preferred = fused && fused[length];
  const usePreferred = preferred && random() < 0.9;
  const sounds = usePreferred ? FUSED_SOUNDS : SOUNDS;
  while (word.length < length) {
    const remaining = length - word.length;
    // Extend long stems with open syllables; the next starts with a consonant.
    let pattern;
    if (remaining > 9) pattern = pick(word ? ['MV', 'KV'] : ['BV', 'CV'], random);
    else {
      const patterns = usePreferred ? preferred : PATTERNS[remaining];
      pattern = pick(patterns, random);
      if (word && pattern[0] === 'V') pattern = patterns[0];
    }
    for (const token of pattern) {
      const chunk = pick(sounds[token], random);
      word += chunk;
    }
  }
  return word;
}

function validJoint(left, right, style) {
  const last = left[left.length - 1];
  const first = right[0];
  if (VOWELS.includes(last) !== VOWELS.includes(first)) return true;
  const pair = last + first;
  if (VOWELS.includes(last)) {
    return NUCLEI.includes(pair) && !VOWELS.includes(left[left.length - 2]) && !VOWELS.includes(right[1]);
  }
  const doubleLeft = CONSONANTS.includes(left[left.length - 2]);
  const doubleRight = CONSONANTS.includes(right[1]);
  if ((doubleLeft && doubleRight) || (doubleRight && CONSONANTS.includes(right[2])) ||
      (doubleLeft && CONSONANTS.includes(left[left.length - 3]))) return false;
  if (last === first && (left[left.length - 2] === last || right[1] === last)) return false;
  // Capitalization makes the two parts easier to parse.
  return style === 'camel' || style === 'pascal' || left.length === 1 || right.length === 1 ||
    (!doubleLeft && !doubleRight && JOINTS.has(pair));
}

function capitalize(word) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function minPart(total) {
  return total < 6 ? Math.floor(total / 2) : Math.max(3, Math.floor(total / 2) - 1);
}

function splitLengths(total, random) {
  const min = minPart(total);
  const first = min + randInt(random, total - 2 * min + 1);
  return [first, total - first];
}

function buildCombos(config) {
  const wordCounts = config.wordCount === undefined ? [1, 2] : [config.wordCount];
  const styles = config.style === undefined ? STYLES : [config.style];
  const combos = [];
  for (const wordCount of wordCounts) {
    for (const style of styles) {
      const sep = wordCount === 2 && (style === 'kebab' || style === 'snake') ? 1 : 0;
      if (wordCount + sep + config.digits.countMax <= config.maxLength) {
        combos.push({ wordCount, style, sep });
      }
    }
  }
  if (combos.length === 0) {
    throw new RangeError('No wordCount/style/digits configuration fits maxLength');
  }
  return combos;
}

// Count distinct choices, not weights. Different patterns or splits may
// overlap, so the sum is an upper bound until we apply the actual filters.
const DISTINCT = Object.fromEntries(Object.entries(SOUNDS).map(([key, values]) => [key, [...new Set(values)]]));
const WORD_SPACE = PATTERNS.map(patterns => {
  let total = 0;
  for (const pattern of new Set(patterns)) {
    let size = 1;
    for (const token of pattern) size *= DISTINCT[token].length;
    total += size;
  }
  return total;
});

function* layouts(combos, config) {
  const singleKinds = new Set();
  for (const combo of combos) {
    if (combo.wordCount === 1) {
      const kind = combo.style === 'pascal' ? 'upper' : 'lower';
      if (singleKinds.has(kind)) continue;
      singleKinds.add(kind);
    }
    for (let d = config.digits.countMin; d <= config.digits.countMax; d++) {
      const minL = Math.max(config.minLength, combo.wordCount + combo.sep + d);
      for (let L = minL; L <= config.maxLength; L++) {
        const letters = L - combo.sep - d;
        const min = minPart(letters);
        const start = combo.wordCount === 1 ? letters : min;
        const end = combo.wordCount === 1 ? letters : letters - min;
        for (let a = start; a <= end; a++) {
          const positions = d && config.digits.position === 'any' ? ['start', 'end'] : [config.digits.position];
          yield { style: combo.style, a, b: letters - a, d, positions };
        }
      }
    }
  }
}

function* expand(pattern, prefix = '') {
  if (!pattern) yield prefix;
  else for (const chunk of DISTINCT[pattern[0]]) yield* expand(pattern.slice(1), prefix + chunk);
}

function shortWords(length) {
  if (!length) return [''];
  const words = [];
  for (const pattern of new Set(PATTERNS[length])) {
    for (const word of expand(pattern)) words.push(word);
  }
  return words;
}

function denseBatch(combos, config, random) {
  const { count } = config;
  const threshold = Math.min(120000, count * 8);
  let total = 0;
  for (const { a, b, d, positions } of layouts(combos, config)) {
    const left = WORD_SPACE[a] ?? Infinity;
    const right = b ? WORD_SPACE[b] ?? Infinity : 1;
    total += left * right * 10 ** d * positions.length;
    if (total > threshold && total >= count) return null;
  }
  if (total < count) throw new RangeError('Not enough distinct usernames for the requested count');

  // Sampling without replacement avoids waiting for the rarest short handles.
  const pool = new Set();
  for (const { style, a, b, d, positions } of layouts(combos, config)) {
    const seconds = shortWords(b);
    for (const first of shortWords(a)) {
      for (const second of seconds) {
        const base = assemble(first, second, style);
        if (base === null) continue;
        for (let i = 0; i < 10 ** d; i++) {
          const digits = d ? String(i).padStart(d, '0') : '';
          for (const pos of positions) pool.add(pos === 'start' ? digits + base : base + digits);
        }
      }
    }
  }
  if (pool.size < count) throw new RangeError('Not enough distinct usernames for the requested count');
  const values = Array.from(pool);
  for (let i = 0; i < count; i++) {
    const j = i + randInt(random, values.length - i);
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values.slice(0, count);
}

const BLOCKED = new RegExp(FORBIDDEN.join('|'));

function assemble(first, second, style) {
  const letters = (first + second).toLowerCase().replace(/[^a-z]/g, '');
  if (BLOCKED.test(letters) || letters === 'ass' || first === 'ass' || second === 'ass') return null;
  if (/([a-z]{2,3})\1/.test(letters)) return null;
  if (!second) return style === 'pascal' ? capitalize(first) : first;
  if (style === 'snake') return first + '_' + second;
  if (style === 'kebab') return first + '-' + second;
  if (!validJoint(first, second, style)) return null;
  if (style === 'pascal') return capitalize(first) + capitalize(second);
  return first + (style === 'camel' ? capitalize(second) : second);
}

function generateCandidate(config, combos, random) {
  const combo = combos[randInt(random, combos.length)];
  const d = config.digits.countMin + randInt(random, config.digits.countMax - config.digits.countMin + 1);
  const minL = Math.max(config.minLength, combo.wordCount + combo.sep + d);
  const overhead = combo.sep + d;
  const preferredMin = Math.max(minL, (combo.wordCount === 1 ? 4 : 7) + overhead);
  const preferredMax = Math.min(config.maxLength, (combo.wordCount === 1 ? 9 : 15) + overhead);
  const prefer = minL < config.maxLength && preferredMin <= preferredMax && random() < 0.8;
  const L = prefer ? preferredMin + randInt(random, preferredMax - preferredMin + 1)
    : minL + randInt(random, config.maxLength - minL + 1);
  const lettersBudget = L - combo.sep - d;
  let letters;
  if (combo.wordCount === 1) {
    letters = assemble(buildWord(lettersBudget, random), '', combo.style);
  } else {
    const [first, second] = splitLengths(lettersBudget, random);
    const fused = combo.style === 'lower';
    const left = buildWord(first, random, fused && FUSED_STEMS);
    const right = buildWord(second, random, fused && FUSED_ENDINGS);
    letters = assemble(left, right, combo.style);
  }
  if (letters === null || !d) return letters;
  let digitText = '';
  for (let i = 0; i < d; i++) digitText += String(randInt(random, 10));
  let position = config.digits.position;
  if (position === 'any') position = random() < 0.5 ? 'start' : 'end';
  return position === 'start' ? digitText + letters : letters + digitText;
}

function generationLimit() {
  const error = new Error('Generation limit exceeded');
  error.code = 'GENERATION_LIMIT';
  return error;
}

function generateUsername(options) {
  const config = normalizeOptions(options);
  const combos = buildCombos(config);
  const random = makeRandom(config.seed);
  const limit = Math.max(128, 32 * (config.count === undefined ? 1 : config.count));
  if (config.count === undefined) {
    for (let attempt = 0; attempt < limit; attempt++) {
      const candidate = generateCandidate(config, combos, random);
      if (candidate !== null) return candidate;
    }
    throw generationLimit();
  }
  const batch = denseBatch(combos, config, random);
  if (batch) return batch;
  const results = new Set();
  for (let attempt = 0; attempt < limit && results.size < config.count; attempt++) {
    const candidate = generateCandidate(config, combos, random);
    if (candidate !== null) results.add(candidate);
  }
  if (results.size < config.count) throw generationLimit();
  return Array.from(results);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { generateUsername };
} else {
  root.generateUsername = generateUsername;
}

})(typeof globalThis !== 'undefined' ? globalThis : this);
