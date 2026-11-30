import type { BaseColumnConfiguration, ColumnConfiguration, Keys } from '../internal/types.js';
import { createColumnConfiguration, isString, resolveCondition } from '../internal/utils.js';
import type {
  FilterCriteria,
  FilterExpression,
  FilterOperation,
  ResolvedFilter,
  ResolvedFilterGroup,
} from '../operations/filter/types.js';
import type { ResolvedSort, SortingExpression } from '../operations/sort/types.js';

/** `'replace'` drops the stored sorting first. `'merge'` updates it per column. */
type SortWrite = 'replace' | 'merge';

/** `'replace'` drops the stored filters first. `'append'` adds to them. */
type FilterWrite = 'replace' | 'append';

type ExpressionKind = 'sort' | 'filter';

/** Column options to change, matched by `field`. */
type ColumnPatch<T extends object> = Pick<BaseColumnConfiguration<T>, 'field'> &
  Partial<BaseColumnConfiguration<T>>;

/** The resolved sorting and filter expressions. */
interface Query<T> {
  sorting: ResolvedSort<T>[];
  filtering: ResolvedFilterGroup<T>[];
}

/** A stored filter expression: the handle for `modify` and `remove`. Stable across changes. */
interface FilterEntry<T> {
  readonly expression: Readonly<FilterExpression<T>>;
  /** Undefined while unresolved. */
  readonly resolved?: ResolvedFilter<T>;
}

/** The model's own, writable view of an entry. */
type StoredEntry<T> = { -readonly [K in keyof FilterEntry<T>]: FilterEntry<T>[K] };

/** The criteria of a filter expression that names none. */
const DEFAULT_CRITERIA: FilterCriteria = 'and';

/** Column option names, read off the defaults. */
const COLUMN_KEYS = Object.keys(createColumnConfiguration<Record<string, unknown>>({}));

/** Holds the columns and the expressions as given, and derives the query. See `model.spec.md`. */
class GridModel<T extends object> {
  #columns: ColumnConfiguration<T>[] = [];
  #sorting = new Map<Keys<T>, Readonly<SortingExpression<T>>>();
  #filters = new Map<Keys<T>, StoredEntry<T>[]>();
  #query: Query<T> = { sorting: [], filtering: [] };

  /** Entries warned about. Cleared once they resolve. */
  #warned = new WeakSet<StoredEntry<T>>();

  readonly #onChange: () => void;

  constructor(onChange: () => void) {
    this.#onChange = onChange;
  }

  /** Defaults applied. A new array per change. */
  public get columns(): ColumnConfiguration<T>[] {
    return this.#columns;
  }

  /** As given. Copies. */
  public get sorting(): SortingExpression<T>[] {
    return Array.from(this.#sorting.values(), (expr) => ({ ...expr }) as SortingExpression<T>);
  }

  /** As given, unresolved included. Copies. */
  public get filtering(): FilterExpression<T>[] {
    return Array.from(this.#filters.values()).flatMap((entries) =>
      entries.map((entry) => ({ ...entry.expression }) as FilterExpression<T>)
    );
  }

  /** The same object until it changes. */
  public get query(): Query<T> {
    return this.#query;
  }

  /** Replaces all columns. */
  public setColumns(configs: Partial<ColumnConfiguration<T>>[]): void {
    this.#columns = configs.map((config) => createColumnConfiguration(config));
    this.#commit();
  }

  /** Patches for unknown fields are ignored. */
  public patchColumns(patches: ColumnPatch<T>[]): void {
    // Write in place first: holders of the current array must see the new objects this cycle.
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

  /** Stores the expressions as given. */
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

  /** Stores the expressions as given. Returns their new entries, in order. */
  public filter(expressions: FilterExpression<T>[], write: FilterWrite): FilterEntry<T>[] {
    if (write === 'replace') {
      this.#filters.clear();
    }

    const added = expressions.map((expression) => this.#add(expression));

    this.#commit();
    return added;
  }

  /** One column's expressions, or all. */
  public clear(kind: ExpressionKind, key?: Keys<T>): void {
    const store = kind === 'sort' ? this.#sorting : this.#filters;

    if (key === undefined) {
      store.clear();
    } else {
      store.delete(key);
    }

    this.#commit();
  }

  /** The column's entries, unresolved included. */
  public entries(key: Keys<T>): FilterEntry<T>[] {
    return [...(this.#filters.get(key) ?? [])];
  }

  /** Whether the entry is still stored. */
  public has(entry: FilterEntry<T>): boolean {
    return this.#find(entry) !== undefined;
  }

  /** The entry keeps its identity and its column. Stale entries are ignored. */
  public modify(entry: FilterEntry<T>, expression: FilterExpression<T>): void {
    const stored = this.#find(entry);

    if (!stored) {
      return;
    }

    stored.expression = Object.freeze({ ...expression, key: stored.expression.key });
    this.#warned.delete(stored);
    this.#commit();
  }

  /** Into `entry` while stored, else as a new entry. Returns the entry holding `expression`. */
  public save(expression: FilterExpression<T>, entry?: FilterEntry<T>): FilterEntry<T> {
    if (entry && this.has(entry)) {
      this.modify(entry, expression);
      return entry;
    }

    return this.filter([expression], 'append')[0];
  }

  /** Stale entries are ignored. */
  public remove(entry: FilterEntry<T>): void {
    const stored = this.#find(entry);

    if (!stored) {
      return;
    }

    const { key } = stored.expression;
    const entries = this.#filters.get(key)!.filter((each) => each !== stored);

    if (entries.length > 0) {
      this.#filters.set(key, entries);
    } else {
      this.#filters.delete(key);
    }

    this.#commit();
  }

  #add(expression: FilterExpression<T>): StoredEntry<T> {
    const entry: StoredEntry<T> = { expression: Object.freeze({ ...expression }) };
    const entries = this.#filters.get(expression.key) ?? [];

    entries.push(entry);
    this.#filters.set(expression.key, entries);
    return entry;
  }

  /** Undefined once removed. */
  #find(entry: FilterEntry<T>): StoredEntry<T> | undefined {
    return this.#filters.get(entry.expression.key)?.find((each) => each === entry);
  }

  /**
   * Re-derives the query and notifies. Unchanged parts keep their identity: readers detect
   * changes by it.
   */
  #commit(): void {
    const next = this.#derive();
    const previous = this.#query;

    const sorting = sameList(previous.sorting, next.sorting, sameSort)
      ? previous.sorting
      : next.sorting;

    const filtering = sameList(previous.filtering, next.filtering, sameGroup)
      ? previous.filtering
      : next.filtering;

    if (sorting !== previous.sorting || filtering !== previous.filtering) {
      this.#query = { sorting, filtering };
    }

    this.#onChange();
  }

  /** Resolves every stored expression against the current columns. */
  #derive(): Query<T> {
    const sorting = Array.from(this.#sorting.values(), (expr) => this.#resolveSort(expr));
    const filtering: ResolvedFilterGroup<T>[] = [];

    for (const [key, entries] of this.#filters) {
      const group: ResolvedFilterGroup<T> = { key, ands: [], ors: [] };

      for (const entry of entries) {
        entry.resolved = this.#resolveFilter(entry);

        if (!entry.resolved) {
          continue;
        }

        (entry.resolved.criteria === 'or' ? group.ors : group.ands).push(entry.resolved);
      }

      // Only unresolved expressions: no group.
      if (group.ands.length > 0 || group.ors.length > 0) {
        filtering.push(group);
      }
    }

    return { sorting, filtering };
  }

  /** The column whose field is `key`, if configured. */
  #column(key: Keys<T>): ColumnConfiguration<T> | undefined {
    return this.#columns.find((column) => column.field === key);
  }

  /** Expression options win. Omitted ones follow the column. */
  #resolveSort(expression: Readonly<SortingExpression<T>>): ResolvedSort<T> {
    const column = this.#column(expression.key);

    return {
      key: expression.key,
      direction: expression.direction,
      caseSensitive: expression.caseSensitive ?? column?.sortingCaseSensitive ?? false,
      comparer: expression.comparer ?? column?.sortConfiguration?.comparer,
    };
  }

  #resolveFilter(entry: StoredEntry<T>): ResolvedFilter<T> | undefined {
    const { expression } = entry;
    const column = this.#column(expression.key);
    const condition = this.#condition(entry, column);

    if (!condition) {
      return undefined;
    }

    return {
      key: expression.key,
      condition,
      searchTerm: expression.searchTerm,
      criteria: expression.criteria ?? DEFAULT_CRITERIA,
      caseSensitive: expression.caseSensitive ?? column?.filteringCaseSensitive ?? false,
    };
  }

  /** An operation runs as is. A name needs a column whose data type offers it. */
  #condition(
    entry: StoredEntry<T>,
    column?: ColumnConfiguration<T>
  ): FilterOperation<unknown> | undefined {
    const { condition } = entry.expression;

    if (!isString(condition)) {
      return condition as FilterOperation<unknown>;
    }

    // Waiting for the column is normal: no warning.
    if (!column) {
      return undefined;
    }

    const operation = resolveCondition(column, condition);

    if (operation) {
      this.#warned.delete(entry);
      return operation;
    }

    this.#warnOnce(entry, column);
    return undefined;
  }

  /** The column lacks the name: likely a caller bug. */
  #warnOnce(entry: StoredEntry<T>, column: ColumnConfiguration<T>): void {
    if (this.#warned.has(entry)) {
      return;
    }

    this.#warned.add(entry);

    // biome-ignore lint/suspicious/noConsole: the expression is user input that silently does nothing
    console.warn(
      `Filter condition '${String(entry.expression.condition)}' is not available for the ` +
        `'${column.dataType}' column '${String(column.field)}'. The expression has no effect.`
    );
  }
}

/** Options present on the patch. Column elements carry them as accessors. */
function pickOptions<T extends object>(patch: ColumnPatch<T>): Partial<ColumnConfiguration<T>> {
  const options: Record<string, unknown> = {};

  for (const key of COLUMN_KEYS) {
    if (key in patch) {
      options[key] = patch[key as keyof typeof patch];
    }
  }

  return options as Partial<ColumnConfiguration<T>>;
}

/** Same length, pairwise `same`. */
function sameList<U>(a: U[], b: U[], same: (x: U, y: U) => boolean): boolean {
  return a.length === b.length && a.every((each, index) => same(each, b[index]));
}

/** Equal in every field the sort operation reads. */
function sameSort<T>(a: ResolvedSort<T>, b: ResolvedSort<T>): boolean {
  return (
    a.key === b.key &&
    a.direction === b.direction &&
    a.caseSensitive === b.caseSensitive &&
    a.comparer === b.comparer
  );
}

/** Equal in every field the filter operation reads. */
function sameFilter<T>(a: ResolvedFilter<T>, b: ResolvedFilter<T>): boolean {
  return (
    a.key === b.key &&
    a.condition === b.condition &&
    Object.is(a.searchTerm, b.searchTerm) &&
    a.criteria === b.criteria &&
    a.caseSensitive === b.caseSensitive
  );
}

/** Same column, same `and` and `or` lists. */
function sameGroup<T>(a: ResolvedFilterGroup<T>, b: ResolvedFilterGroup<T>): boolean {
  return (
    a.key === b.key && sameList(a.ands, b.ands, sameFilter) && sameList(a.ors, b.ors, sameFilter)
  );
}

export type { ColumnPatch, FilterEntry, Query };
export { GridModel };
