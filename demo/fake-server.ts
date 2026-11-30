import type { FilterExpression, FilterOperation, SortingExpression } from '../src/index.js';

/**
 * A pretend backend for the remote data page. It knows only plain data, like a real
 * server: its own filter and sort rules, no grid code. A custom `FilterOperation`
 * is a function it can't run, so it rejects it.
 *
 *   grid ──hook──▶ FakeServer.filter(expressions) ──delay──▶ records
 *        ──hook──▶ FakeServer.sort(records, expressions) ──delay──▶ records
 */

type Operation = 'filter' | 'sort';

/** What the server reports per call, for the event log. */
interface ServerCall {
  call: number;
  operation: Operation;
  request: unknown;
  ms: number;
  result: number | string;
}

type Test = (value: unknown, term: unknown) => boolean;

const isEmpty = (value: unknown) => value === null || value === undefined || value === '';

/** Comparisons fail on empty values, as in SQL. */
const compared =
  (test: (a: number | string, b: number | string) => boolean): Test =>
  (value, term) =>
    !isEmpty(value) && test(value as number | string, term as number | string);

const OPERANDS: Record<string, Test> = {
  equals: (value, term) => value === term,
  doesNotEqual: (value, term) => value !== term,
  contains: (value, term) => String(value ?? '').includes(String(term)),
  doesNotContain: (value, term) => !String(value ?? '').includes(String(term)),
  startsWith: (value, term) => String(value ?? '').startsWith(String(term)),
  endsWith: (value, term) => String(value ?? '').endsWith(String(term)),
  greaterThan: compared((a, b) => a > b),
  lessThan: compared((a, b) => a < b),
  greaterThanOrEqual: compared((a, b) => a >= b),
  lessThanOrEqual: compared((a, b) => a <= b),
  empty: (value) => isEmpty(value),
  notEmpty: (value) => !isEmpty(value),
  true: (value) => value === true,
  false: (value) => value === false,
  all: () => true,
};

/** Reads `address.city` style paths. */
function read(record: object, key: string): unknown {
  return key.split('.').reduce<any>((value, part) => value?.[part], record);
}

type Casing = 'sensitive' | 'insensitive';

/** Reads the casing of a filter or sort expression. */
const casingOf = ({ caseSensitive }: { caseSensitive?: boolean }): Casing =>
  caseSensitive ? 'sensitive' : 'insensitive';

/** Lower-cases strings unless the comparison is case-sensitive. */
function fold(value: unknown, casing: Casing): unknown {
  return typeof value === 'string' && casing === 'insensitive' ? value.toLowerCase() : value;
}

/** Whether `record` passes one expression. */
function test<T extends object>(record: T, expression: FilterExpression<T>): boolean {
  const { key, condition, searchTerm } = expression;
  const name =
    typeof condition === 'object'
      ? (condition as FilterOperation<unknown>).name
      : String(condition);
  const operand = OPERANDS[name];

  if (!operand) {
    throw new Error(`Unsupported operand "${name}"`);
  }

  const casing = casingOf(expression);
  return operand(fold(read(record, key as string), casing), fold(searchTerm, casing));
}

/** Per column: every `and` passes, and one `or` if any. Columns combine with `and`. */
function matches<T extends object>(record: T, expressions: FilterExpression<T>[]): boolean {
  const keys = new Set(expressions.map((e) => e.key));

  for (const key of keys) {
    const own = expressions.filter((e) => e.key === key);
    const ors = own.filter((e) => e.criteria === 'or');
    const ands = own.filter((e) => e.criteria !== 'or');

    if (!ands.every((e) => test(record, e))) {
      return false;
    }

    if (ors.length > 0 && !ors.some((e) => test(record, e))) {
      return false;
    }
  }

  return true;
}

/** Empty values first, then ascending. */
function compare(a: unknown, b: unknown, casing: Casing): number {
  if (isEmpty(a) || isEmpty(b)) {
    return Number(!isEmpty(a)) - Number(!isEmpty(b));
  }

  const [x, y] = [fold(a, casing), fold(b, casing)] as [number | string, number | string];
  return x < y ? -1 : x > y ? 1 : 0;
}

/** A comparator applying the expressions in order. */
function sorter<T extends object>(expressions: SortingExpression<T>[]) {
  const active = expressions.filter((e) => e.direction !== 'none');

  return (a: T, b: T) => {
    for (const expression of active) {
      const { key, direction } = expression;
      const casing = casingOf(expression);
      const result = compare(read(a, key as string), read(b, key as string), casing);

      if (result !== 0) {
        return direction === 'descending' ? -result : result;
      }
    }

    return 0;
  };
}

export class FakeServer<T extends object> {
  /** Base response delay, in ms. */
  public latency = 500;

  /** Random delay up to twice the latency, so responses can arrive out of order. */
  public jitter = false;

  private readonly _records: T[];
  private readonly _report: (call: ServerCall) => void;
  private _failNext = false;
  private _calls = 0;

  constructor(records: T[], report: (call: ServerCall) => void) {
    this._records = records;
    this._report = report;
  }

  /** The next call rejects, like a 500. */
  public failNext(): void {
    this._failNext = true;
  }

  /** Filters the server's own records: the grid's data is never sent. */
  public filter(expressions: FilterExpression<T>[]): Promise<T[]> {
    return this._respond('filter', expressions, () =>
      this._records.filter((record) => matches(record, expressions))
    );
  }

  /** Sorts what the grid sends: the filter step's output. */
  public sort(records: T[], expressions: SortingExpression<T>[]): Promise<T[]> {
    return this._respond('sort', expressions, () => [...records].sort(sorter(expressions)));
  }

  private async _respond(operation: Operation, request: unknown, compute: () => T[]): Promise<T[]> {
    const call = ++this._calls;

    // Decided at request time: an in-flight call keeps its outcome.
    const fail = this._failNext;
    this._failNext = false;

    const ms = this.jitter ? Math.round(Math.random() * this.latency * 2) : this.latency;

    await new Promise((resolve) => setTimeout(resolve, ms));

    try {
      if (fail) {
        throw new Error('Failed on purpose');
      }

      const records = compute();
      this._report({ call, operation, request, ms, result: records.length });
      return records;
    } catch (error) {
      this._report({ call, operation, request, ms, result: (error as Error).message });
      throw error;
    }
  }
}
