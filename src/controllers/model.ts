import type { ColumnConfiguration, Keys } from '../internal/types.js';
import { createColumnConfiguration, getFilterOperandsFor, isString } from '../internal/utils.js';
import type {
  FilterCriteria,
  FilterExpression,
  FilterOperation,
} from '../operations/filter/types.js';
import type { SortingDirection, SortingExpression } from '../operations/sort/types.js';

/**
 * What a change means for the grid:
 *  - `'query'`  - the resolved query changed: re-run the data pipeline.
 *  - `'render'` - anything else (width, visibility, header, an identical rewrite).
 */
type ModelChange = 'query' | 'render';

/** `'replace'` drops the stored sorting first. `'merge'` updates it per column. */
type SortWrite = 'replace' | 'merge';

/** `'replace'` drops the stored filters first. `'append'` adds to them. */
type FilterWrite = 'replace' | 'append';

type ExpressionKind = 'sort' | 'filter';

type ColumnPatch<T extends object> = Partial<ColumnConfiguration<T>> &
  Pick<ColumnConfiguration<T>, 'field'>;

interface ResolvedSort<T> {
  key: Keys<T>;
  direction: SortingDirection;
  caseSensitive: boolean;
  comparer: SortingExpression<T>['comparer'];
}

interface ResolvedFilter<T> {
  key: Keys<T>;
  condition: FilterOperation<unknown>;
  searchTerm: unknown;
  criteria: FilterCriteria;
  caseSensitive: boolean;
}

interface ResolvedFilterGroup<T> {
  key: Keys<T>;
  ands: ResolvedFilter<T>[];
  ors: ResolvedFilter<T>[];
}

/** The sorting and filter expressions that shape the view, resolved against the columns. */
interface Query<T> {
  sorting: ResolvedSort<T>[];
  filtering: ResolvedFilterGroup<T>[];
}

/** A resolved filter expression of a column. The handle for `modify` and `remove`. */
interface FilterEntry<T> {
  readonly expression: Readonly<FilterExpression<T>>;
  readonly resolved: ResolvedFilter<T>;
}

/** A stored filter expression. Its identity is the entry handle. */
interface FilterRecord<T> {
  expression: Readonly<FilterExpression<T>>;
  resolved?: ResolvedFilter<T>;
}

/** Every column option, read off the defaults. A patch copies only these. */
const COLUMN_KEYS = Object.keys(createColumnConfiguration<Record<string, unknown>>({}));

/**
 * Holds the columns and the sorting and filter expressions as the user gave them,
 * and derives the query from both.
 *
 * @remarks
 * See `model.spec.md` next to this file for the rules and the rejected alternatives.
 *
 * ```
 *  columns ─────┐
 *               ├─► derive ─► query ─► onChange('query' | 'render')
 *  expressions ─┘    (on every write)
 * ```
 */
class GridModel<T extends object> {
  #columns: ColumnConfiguration<T>[] = [];
  #sorting = new Map<Keys<T>, Readonly<SortingExpression<T>>>();
  #filters = new Map<Keys<T>, FilterRecord<T>[]>();
  #query: Query<T> = { sorting: [], filtering: [] };

  /** Records already warned about. Cleared when they resolve again. */
  #warned = new WeakSet<FilterRecord<T>>();

  readonly #onChange: (change: ModelChange) => void;

  constructor(onChange: (change: ModelChange) => void) {
    this.#onChange = onChange;
  }

  /** Defaults applied. A new array on every change: consumers dirty-check by identity. */
  public get columns(): ColumnConfiguration<T>[] {
    return this.#columns;
  }

  /** The sorting expressions as given. Copies. */
  public get sorting(): SortingExpression<T>[] {
    return Array.from(this.#sorting.values(), (expr) => ({ ...expr }) as SortingExpression<T>);
  }

  /** The filter expressions as given, unresolved ones included. Copies. */
  public get filtering(): FilterExpression<T>[] {
    return Array.from(this.#filters.values()).flatMap((records) =>
      records.map((record) => ({ ...record.expression }) as FilterExpression<T>)
    );
  }

  /** The resolved query. The same object until it changes. */
  public get query(): Query<T> {
    return this.#query;
  }

  public setColumns(configs: Partial<ColumnConfiguration<T>>[]): void {
    this.#columns = configs.map((config) => createColumnConfiguration(config));
    this.#commit();
  }

  /** Merges each patch into the column with its `field`. Patches for unknown fields are ignored. */
  public patchColumns(patches: ColumnPatch<T>[]): void {
    // NOTE: Write in place first. Holders of the current array (header row, DOM
    // controller) must see the new objects this cycle, not the next.
    for (const patch of patches) {
      const index = this.#columns.findIndex((column) => column.field === patch.field);

      if (index === -1) {
        continue;
      }

      this.#columns[index] = createColumnConfiguration({
        ...this.#columns[index],
        ...pickOptions(patch),
      });
    }

    this.#columns = [...this.#columns];
    this.#commit();
  }

  public sort(expressions: SortingExpression<T>[], write: SortWrite): void {
    if (write === 'replace') {
      this.#sorting.clear();
    }

    for (const expression of expressions) {
      // `'none'` clears the column's sort.
      if (expression.direction === 'none') {
        this.#sorting.delete(expression.key);
        continue;
      }

      const stored = write === 'merge' ? this.#sorting.get(expression.key) : undefined;
      this.#sorting.set(expression.key, Object.freeze({ ...stored, ...expression }));
    }

    this.#commit();
  }

  public filter(expressions: FilterExpression<T>[], write: FilterWrite): void {
    if (write === 'replace') {
      this.#filters.clear();
    }

    for (const expression of expressions) {
      const records = this.#filters.get(expression.key) ?? [];
      records.push({ expression: Object.freeze({ ...expression }) });
      this.#filters.set(expression.key, records);
    }

    this.#commit();
  }

  /** Removes the expressions of one column, or of all columns. */
  public clear(kind: ExpressionKind, key?: Keys<T>): void {
    const store = kind === 'sort' ? this.#sorting : this.#filters;

    if (key === undefined) {
      store.clear();
    } else {
      store.delete(key);
    }

    this.#commit();
  }

  /** The resolved filter expressions of a column. Each is stable across changes. */
  public entries(key: Keys<T>): FilterEntry<T>[] {
    return (this.#filters.get(key) ?? []).filter(
      (record): record is FilterEntry<T> => record.resolved !== undefined
    );
  }

  /** Replaces the expression behind an entry. The entry keeps its identity and its column. */
  public modify(entry: FilterEntry<T>, expression: FilterExpression<T>): void {
    const record = this.#find(entry);

    if (!record) {
      return;
    }

    record.expression = Object.freeze({ ...expression, key: record.expression.key });
    this.#warned.delete(record);
    this.#commit();
  }

  public remove(entry: FilterEntry<T>): void {
    const record = this.#find(entry);

    if (!record) {
      return;
    }

    const { key } = record.expression;
    const records = this.#filters.get(key)!.filter((each) => each !== record);

    if (records.length > 0) {
      this.#filters.set(key, records);
    } else {
      this.#filters.delete(key);
    }

    this.#commit();
  }

  /** The stored record behind an entry. Undefined once removed or cleared. */
  #find(entry: FilterEntry<T>): FilterRecord<T> | undefined {
    return this.#filters.get(entry.expression.key)?.find((record) => record === entry);
  }

  /** Re-derives the query and reports what the write changed. */
  #commit(): void {
    const query = this.#derive();
    const change: ModelChange = sameQuery(this.#query, query) ? 'render' : 'query';

    if (change === 'query') {
      this.#query = query;
    }

    this.#onChange(change);
  }

  #derive(): Query<T> {
    const sorting = Array.from(this.#sorting.values(), (expr) => this.#resolveSort(expr));
    const filtering: ResolvedFilterGroup<T>[] = [];

    for (const [key, records] of this.#filters) {
      const group: ResolvedFilterGroup<T> = { key, ands: [], ors: [] };

      for (const record of records) {
        record.resolved = this.#resolveFilter(record);

        if (!record.resolved) {
          continue;
        }

        (record.resolved.criteria === 'or' ? group.ors : group.ands).push(record.resolved);
      }

      // Only unresolved expressions: the column does not filter.
      if (group.ands.length > 0 || group.ors.length > 0) {
        filtering.push(group);
      }
    }

    return { sorting, filtering };
  }

  #column(key: Keys<T>): ColumnConfiguration<T> | undefined {
    return this.#columns.find((column) => column.field === key);
  }

  /** Options set on the expression win. Omitted ones follow the column, if any. */
  #resolveSort(expression: Readonly<SortingExpression<T>>): ResolvedSort<T> {
    const column = this.#column(expression.key);

    return {
      key: expression.key,
      direction: expression.direction,
      caseSensitive: expression.caseSensitive ?? column?.sortingCaseSensitive ?? false,
      comparer: expression.comparer ?? column?.sortConfiguration?.comparer,
    };
  }

  #resolveFilter(record: FilterRecord<T>): ResolvedFilter<T> | undefined {
    const { expression } = record;
    const column = this.#column(expression.key);
    const condition = this.#condition(record, column);

    if (!condition) {
      return undefined;
    }

    return {
      key: expression.key,
      condition,
      searchTerm: expression.searchTerm,
      criteria: expression.criteria ?? 'and',
      caseSensitive: expression.caseSensitive ?? column?.filteringCaseSensitive ?? false,
    };
  }

  /**
   * The operation behind a condition. An operation runs without a column. A name needs
   * the column's data type: `'contains'` resolves on a `string` column, not on a `number` one.
   */
  #condition(
    record: FilterRecord<T>,
    column?: ColumnConfiguration<T>
  ): FilterOperation<unknown> | undefined {
    const { condition } = record.expression;

    if (!isString(condition)) {
      return condition as FilterOperation<unknown>;
    }

    // Waiting for its column is expected: stay silent.
    if (!column) {
      return undefined;
    }

    const operation = operationFor(column, condition);

    if (operation) {
      this.#warned.delete(record);
      return operation;
    }

    this.#warnOnce(record, column);
    return undefined;
  }

  /** The column exists but lacks the condition: likely a caller bug. Warn once per record. */
  #warnOnce(record: FilterRecord<T>, column: ColumnConfiguration<T>): void {
    if (this.#warned.has(record)) {
      return;
    }

    this.#warned.add(record);

    // biome-ignore lint/suspicious/noConsole: the expression is user input that silently does nothing
    console.warn(
      `Filter condition '${String(record.expression.condition)}' is not available for the ` +
        `'${column.dataType}' column '${String(column.field)}'. The expression has no effect.`
    );
  }
}

/** Copies the column options present on a patch. A column element carries them as accessors. */
function pickOptions<T extends object>(patch: ColumnPatch<T>): Partial<ColumnConfiguration<T>> {
  const options: Record<string, unknown> = {};

  for (const key of COLUMN_KEYS) {
    if (key in patch) {
      options[key] = patch[key as keyof typeof patch];
    }
  }

  return options as Partial<ColumnConfiguration<T>>;
}

/** Own keys only: `'toString'` is not a condition. */
function operationFor<T extends object>(
  column: ColumnConfiguration<T>,
  name: string
): FilterOperation<unknown> | undefined {
  const operands = getFilterOperandsFor(column) as Record<string, FilterOperation<unknown>>;
  return Object.hasOwn(operands, name) ? operands[name] : undefined;
}

function sameList<U>(a: U[], b: U[], same: (x: U, y: U) => boolean): boolean {
  return a.length === b.length && a.every((each, index) => same(each, b[index]));
}

function sameSort<T>(a: ResolvedSort<T>, b: ResolvedSort<T>): boolean {
  return (
    a.key === b.key &&
    a.direction === b.direction &&
    a.caseSensitive === b.caseSensitive &&
    a.comparer === b.comparer
  );
}

function sameFilter<T>(a: ResolvedFilter<T>, b: ResolvedFilter<T>): boolean {
  return (
    a.key === b.key &&
    a.condition === b.condition &&
    Object.is(a.searchTerm, b.searchTerm) &&
    a.criteria === b.criteria &&
    a.caseSensitive === b.caseSensitive
  );
}

function sameGroup<T>(a: ResolvedFilterGroup<T>, b: ResolvedFilterGroup<T>): boolean {
  return (
    a.key === b.key && sameList(a.ands, b.ands, sameFilter) && sameList(a.ors, b.ors, sameFilter)
  );
}

function sameQuery<T>(a: Query<T>, b: Query<T>): boolean {
  return sameList(a.sorting, b.sorting, sameSort) && sameList(a.filtering, b.filtering, sameGroup);
}

export type {
  ColumnPatch,
  FilterEntry,
  ModelChange,
  Query,
  ResolvedFilter,
  ResolvedFilterGroup,
  ResolvedSort,
};
export { GridModel };
