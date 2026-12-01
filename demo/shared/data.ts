/** Seeded demo data: a seed always yields the same rows, so bugs reproduce. */

export const SEED_PARAM = 'seed';

const DEFAULT_SEED = 1;

/** mulberry32 maps a 32-bit integer to [0, 1). */
const UINT32_RANGE = 2 ** 32;

/** Share of empty values, so `empty` filters match something. */
const EMPTY_RATE = 0.05;

export const SEED = readSeed();

function readSeed(): number {
  const value = Number(new URLSearchParams(location.search).get(SEED_PARAM));
  return Number.isInteger(value) && value > 0 ? value : DEFAULT_SEED;
}

interface Random {
  /** 0 <= n < max */
  int(max: number): number;
  pick<T>(items: readonly T[]): T;
  chance(rate: number): boolean;
}

/** mulberry32 */
function createRandom(): Random {
  let state = SEED;

  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / UINT32_RANGE;
  };

  const int = (max: number) => Math.floor(next() * max);

  return {
    int,
    pick: (items) => items[int(items.length)],
    chance: (rate) => next() < rate,
  };
}

export const PRIORITIES = ['low', 'standard', 'high'] as const;

type Priority = (typeof PRIORITIES)[number];

/** By rank, not alphabetically. */
export const byRank = (a: Priority, b: Priority) => PRIORITIES.indexOf(a) - PRIORITIES.indexOf(b);

export type User = {
  id: number;
  name: string;
  age: number | null;
  subscribed: boolean;
  satisfaction: number;
  priority: Priority;
  email: string;
  avatar: string;
  address: {
    city: string;
    country: string;
  };
};

const FIRST_NAMES = [
  'Alice',
  'Bob',
  'Carol',
  'Dave',
  'Erin',
  'Frank',
  'Grace',
  'Heidi',
  'Ivan',
  'Judy',
];
const LAST_NAMES = ['Smith', 'Jones', 'Brown', 'Taylor', 'Wilson', 'Davies', 'Evans', 'Thomas'];

const PLACES = [
  { city: 'New York', country: 'USA' },
  { city: 'Chicago', country: 'USA' },
  { city: 'Houston', country: 'USA' },
  { city: 'London', country: 'UK' },
  { city: 'Paris', country: 'France' },
  { city: 'Berlin', country: 'Germany' },
  { city: 'Tokyo', country: 'Japan' },
  { city: 'Sydney', country: 'Australia' },
];

const USER_COUNT = 1_000;
const COIN_FLIP = 0.5;
const LOWER_CASE_RATE = 0.1;
const UPPER_CASE_RATE = 0.05;
const AVATAR_COUNT = 100;
const MIN_AGE = 18;
const MAX_AGE = 90;
export const MAX_SATISFACTION = 6;

/** Restarts the sequence per call: the same count yields the same rows. */
export function createUsers(count = USER_COUNT): User[] {
  const random = createRandom();
  return Array.from({ length: count }, (_, id) => createUser(id, random));
}

function createUser(id: number, random: Random): User {
  const name = mixCase(`${random.pick(FIRST_NAMES)} ${random.pick(LAST_NAMES)}`, random);
  const gender = random.chance(COIN_FLIP) ? 'women' : 'men';

  return {
    id,
    name,
    age: random.chance(EMPTY_RATE) ? null : MIN_AGE + random.int(MAX_AGE - MIN_AGE),
    subscribed: random.chance(COIN_FLIP),
    satisfaction: random.int(MAX_SATISFACTION),
    priority: random.pick(PRIORITIES),
    email: random.chance(EMPTY_RATE)
      ? ''
      : `${name.replace(' ', '.').toLowerCase()}${id}@example.com`,
    avatar: `https://static.infragistics.com/xplatform/images/people/${gender}/${random.int(AVATAR_COUNT)}.jpg`,
    address: { ...random.pick(PLACES) },
  };
}

/** Some lower or upper case, so case-sensitive sort and filter differ: `alice`, `ALICE`. */
function mixCase(name: string, random: Random): string {
  if (random.chance(LOWER_CASE_RATE)) {
    return name.toLowerCase();
  }

  if (random.chance(UPPER_CASE_RATE)) {
    return name.toUpperCase();
  }

  return name;
}

export type WideRow = Record<string, number | string>;

const WORDS = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel'];
const MAX_NUMBER = 10_000;

/** `id`, then alternating number and string columns: `c1` number, `c2` string, ... */
export function wideFields(columns: number): string[] {
  return ['id', ...Array.from({ length: columns - 1 }, (_, i) => `c${i + 1}`)];
}

export function isNumberField(field: string): boolean {
  return field === 'id' || Number(field.slice(1)) % 2 === 1;
}

export function createWideRows(count: number, columns: number): WideRow[] {
  const random = createRandom();
  const fields = wideFields(columns).slice(1);
  const numeric = fields.map(isNumberField);

  // Copies of one template share its shape. Adding 50 keys one by one would
  // turn each row into a hash table and skew the timings.
  const template: WideRow = Object.fromEntries(wideFields(columns).map((f) => [f, 0]));

  return Array.from({ length: count }, (_, id) => {
    const row: WideRow = { ...template, id };

    for (let i = 0; i < fields.length; i++) {
      row[fields[i]] = numeric[i] ? random.int(MAX_NUMBER) : random.pick(WORDS);
    }

    return row;
  });
}
