(function (root) {
'use strict';

// Weights: letters (1.0), digits (0.7), safe symbols (0.5), special symbols (0.4).
const PASSWORD_CHARS = {
  upper: { str: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', w: 1.0 },
  lower: { str: 'abcdefghijklmnopqrstuvwxyz', w: 1.0 },
  digits: { str: '0123456789', w: 0.7 },
  safe: { str: '-_=+', w: 0.5 },
  special: { str: '!@#$%^&*()[]{}|;:,.<>?', w: 0.4 }
};
const PASSWORD_GROUPS = ['upper', 'lower', 'digits', 'safe', 'special'];
const WEIGHT_MULTIPLIER = 10;
const MIN_PASSWORD_LENGTH = 4;
const MAX_PASSWORD_LENGTH = 128;

function readLength(value) {
  if (value === undefined) return 16;
  if (typeof value !== 'number') throw new TypeError('"length" must be a number');
  if (!Number.isInteger(value) || value < MIN_PASSWORD_LENGTH || value > MAX_PASSWORD_LENGTH) {
    throw new RangeError(`"length" must be an integer between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH}`);
  }
  return value;
}

function readCount(value) {
  if (value === undefined) return undefined;
  if (typeof value !== 'number') throw new TypeError('"count" must be a number');
  if (!Number.isInteger(value) || value < 1 || value > 0xFFFFFFFF) {
    throw new RangeError('"count" must be a positive integer not exceeding 2^32 - 1');
  }
  return value;
}

function readBool(options, key) {
  const value = options[key];
  if (value === undefined) return true;
  if (typeof value !== 'boolean') throw new TypeError(`"${key}" must be a boolean`);
  return value;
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

function normalizeOptions(options) {
  if (options === undefined) options = {};
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('options must be an object');
  }
  const known = ['length', 'count', ...PASSWORD_GROUPS, 'seed'];
  for (const key of Object.keys(options)) {
    if (!known.includes(key)) throw new TypeError(`Unknown option "${key}"`);
  }
  const sets = {};
  for (const group of PASSWORD_GROUPS) sets[group] = readBool(options, group);
  return {
    length: readLength(options.length),
    count: readCount(options.count),
    sets,
    seed: readSeed(options.seed)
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

function buildPool(sets) {
  let pool = '';
  let distinct = '';
  for (const group of PASSWORD_GROUPS) {
    if (!sets[group]) continue;
    const { str, w } = PASSWORD_CHARS[group];
    pool += str.repeat(Math.ceil(w * WEIGHT_MULTIPLIER));
    distinct += str;
  }
  return { pool, distinct };
}

function generateOne(length, pool, random) {
  let password = '';
  for (let i = 0; i < length; i++) {
    password += pool.charAt(Math.floor(random() * pool.length));
  }
  return password;
}

function generationLimit() {
  const error = new Error('Generation limit exceeded');
  error.code = 'GENERATION_LIMIT';
  return error;
}

function generatePassword(options) {
  const config = normalizeOptions(options);
  const { pool, distinct } = buildPool(config.sets);
  if (!pool) throw new RangeError('At least one character type must be selected');
  const random = makeRandom(config.seed);
  if (config.count === undefined) return generateOne(config.length, pool, random);

  const available = distinct.length ** config.length;
  if (available < config.count) {
    throw new RangeError('Not enough distinct passwords for the requested count');
  }
  const limit = Math.max(128, 32 * config.count);
  const results = new Set();
  for (let attempt = 0; attempt < limit && results.size < config.count; attempt++) {
    results.add(generateOne(config.length, pool, random));
  }
  if (results.size < config.count) throw generationLimit();
  return Array.from(results);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { generatePassword, PASSWORD_CHARS };
} else {
  root.generatePassword = generatePassword;
}

})(typeof globalThis !== 'undefined' ? globalThis : this);
