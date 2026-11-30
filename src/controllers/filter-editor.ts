import type { ColumnConfiguration, Keys } from '../internal/types.js';
import { getFilterOperandsFor, resolveCondition, visibleColumns } from '../internal/utils.js';
import type {
  BaseFilterExpression,
  FilterExpression,
  FilterOperation,
} from '../operations/filter/types.js';
import type { FilterEventType } from './filter.js';
import type { FilterEntry, GridModel } from './model.js';

/** A resolved entry: the filter row shows only these. */
export type ShownEntry<T> = Required<FilterEntry<T>>;

export function isShown<T>(entry: FilterEntry<T>): entry is ShownEntry<T> {
  return entry.resolved !== undefined;
}

/** Writes filters behind the `filtering` and `filtered` events. `FilterController` in the grid. */
export interface FilterWriter<T extends object> {
  /** @returns The entry holding `expression`, or `undefined` when canceled. */
  filterWithEvent(
    expression: FilterExpression<T>,
    type: FilterEventType,
    entry?: FilterEntry<T>
  ): FilterEntry<T> | undefined;
  removeExpression(entry: FilterEntry<T>): void;
  removeAllExpressions(key: Keys<T>): void;
}

/** The open editor. */
export interface EditorSession<T extends object> {
  /** Its current configuration. */
  readonly column: ColumnConfiguration<T>;
  /** What the user entered. Its condition is an operation. */
  readonly draft: FilterExpression<T>;
  /** The stored entry the draft edits. Without one, the next commit adds. */
  readonly entry?: FilterEntry<T>;
}

/** What the filter row can do. */
export interface FilterEditorActions<T extends object> {
  open(key: Keys<T>, entry?: ShownEntry<T>): void;
  move(key?: Keys<T>): void;
  close(): void;
  edit(entry: ShownEntry<T>): void;
  input(text: string): void;
  condition(name: string): void;
  next(): void;
  toggleCriteria(entry: ShownEntry<T>): void;
  remove(entry: FilterEntry<T>): void;
  removeAll(): void;
}

/** What the filter row renders. A new object only when a part changes. */
export interface FilterEditorState<T extends object> {
  readonly columns: ColumnConfiguration<T>[];
  /** Resolved entries per column, in the order given. */
  readonly entries: ReadonlyMap<Keys<T>, ShownEntry<T>[]>;
  /** Undefined while closed. */
  readonly open?: EditorSession<T>;
  readonly actions: FilterEditorActions<T>;
}

/** A new draft on the column's first condition. Omitted options follow the column. */
function newDraft<T extends object>(column: ColumnConfiguration<T>): EditorSession<T> {
  const condition = Object.values(getFilterOperandsFor(column))[0];
  const draft = { key: column.field, condition } as unknown as FilterExpression<T>;

  return { column, draft };
}

/** Edits `entry` through a draft that holds its operation. */
function draftOf<T extends object>(
  column: ColumnConfiguration<T>,
  entry: ShownEntry<T>
): EditorSession<T> {
  const draft = { ...entry.expression, condition: entry.resolved.condition };
  return { column, draft: draft as FilterExpression<T>, entry };
}

/** Number columns parse. An empty or invalid term is none. */
function parseTerm<T extends object>(column: ColumnConfiguration<T>, text: string): unknown {
  if (column.dataType !== 'number') {
    return text || undefined;
  }

  const value = Number.parseFloat(text);
  return Number.isNaN(value) ? undefined : value;
}

/** The filter row's editing session. No DOM. See `filter-editor.spec.md`. */
export class FilterEditor<T extends object> implements FilterEditorActions<T> {
  readonly #model: GridModel<T>;
  readonly #writer: FilterWriter<T>;
  readonly #onChange: () => void;

  /** Replaced on each change: `state` compares it by identity. */
  #session?: EditorSession<T>;

  #state?: FilterEditorState<T>;

  /** What `#state` was built from. */
  #basis: unknown[] = [];

  constructor(model: GridModel<T>, writer: FilterWriter<T>, onChange: () => void) {
    this.#model = model;
    this.#writer = writer;
    this.#onChange = onChange;
  }

  /** A new object only when the session, the filters or the columns changed. */
  public get state(): FilterEditorState<T> {
    const session = this.#current;
    const { columns, query } = this.#model;
    const basis = [session, columns, query.filtering];

    if (this.#state && basis.every((part, index) => part === this.#basis[index])) {
      return this.#state;
    }

    this.#basis = basis;
    this.#state = Object.freeze({
      columns,
      entries: new Map(query.filtering.map(({ key }) => [key, this.#shown(key)])),
      open: session && { ...session, entry: this.#editing },
      actions: this,
    });

    return this.#state;
  }

  /** Opens on the column with a new draft, or on `entry`. */
  public open(key: Keys<T>, entry?: ShownEntry<T>): void {
    const column = this.#filterable(key);

    if (!column) {
      return;
    }

    this.#set(entry ? draftOf(column, entry) : newDraft(column));
  }

  /** A header click moves an open editor to a filterable column, with a new draft. */
  public move(key?: Keys<T>): void {
    const column = this.#filterable(key);

    if (!(this.#current && column)) {
      return;
    }

    this.#set(newDraft(column));
  }

  public close(): void {
    if (!this.#current) {
      return;
    }

    this.#set(undefined);
  }

  /** The draft takes the entry's values. */
  public edit(entry: ShownEntry<T>): void {
    const session = this.#current;

    if (!session) {
      return;
    }

    this.#set(draftOf(session.column, entry));
  }

  /** A term adds, or modifies the edited entry. No term removes the edited entry. */
  public input(text: string): void {
    const session = this.#current;

    if (!session) {
      return;
    }

    const term = parseTerm(session.column, text);

    if (term !== undefined) {
      this.#commit(session, { searchTerm: term as FilterExpression<T>['searchTerm'] });
      return;
    }

    const entry = this.#editing;
    this.#set({ ...session, draft: { ...session.draft, searchTerm: undefined } });

    if (entry) {
      this.#writer.removeExpression(entry);
    }
  }

  /** Commits when the draft has a term or the condition is unary. Otherwise only the draft changes. */
  public condition(name: string): void {
    const session = this.#current;
    const condition = session && resolveCondition(session.column, name);

    // The dropdown lists the column's operands, so this holds. Guard the type anyway.
    if (!(session && condition)) {
      return;
    }

    if (session.draft.searchTerm !== undefined || condition.unary) {
      this.#commit(session, { condition });
      return;
    }

    this.#set({ ...session, draft: { ...session.draft, condition } });
  }

  /** A new draft on the same column. The committed filter stays. */
  public next(): void {
    const session = this.#current;

    if (!session) {
      return;
    }

    this.#set(newDraft(session.column));
  }

  /** Flips `and` and `or`. An edited entry keeps its draft, so its next commit keeps the toggle. */
  public toggleCriteria(entry: ShownEntry<T>): void {
    const session = this.#current;
    const editing = session !== undefined && this.#editing === entry;

    const criteria = entry.resolved.criteria === 'and' ? 'or' : 'and';
    const toggled = { ...entry.expression, criteria } as FilterExpression<T>;
    const committed = this.#writer.filterWithEvent(toggled, 'modify', entry);

    if (!(editing && committed && isShown(committed))) {
      return;
    }

    this.#set(draftOf(session.column, committed));
  }

  /** Removing the edited entry starts a new draft. */
  public remove(entry: FilterEntry<T>): void {
    const session = this.#current;
    const editing = session !== undefined && this.#editing === entry;

    this.#writer.removeExpression(entry);

    if (editing) {
      this.#set(newDraft(session.column));
    }
  }

  /** Clears the open column's filters. */
  public removeAll(): void {
    const session = this.#current;

    if (!session) {
      return;
    }

    this.#writer.removeAllExpressions(session.column.field);
  }

  /**
   * The session on its column's current configuration. It ends for good once the column
   * can't be filtered. No `onChange`: the column change already re-renders the grid.
   */
  get #current(): EditorSession<T> | undefined {
    const session = this.#session;

    if (!session) {
      return undefined;
    }

    const column = this.#filterable(session.column.field);

    if (column !== session.column) {
      this.#session = column && { ...session, column };
    }

    return this.#session;
  }

  /** The session's entry, while stored. */
  get #editing(): FilterEntry<T> | undefined {
    const entry = this.#current?.entry;
    return entry && this.#model.has(entry) ? entry : undefined;
  }

  /** The column, while visible and filterable. */
  #filterable(key?: Keys<T>): ColumnConfiguration<T> | undefined {
    return visibleColumns(this.#model.columns).find(
      (column) => column.field === key && column.filterable
    );
  }

  #shown(key: Keys<T>): ShownEntry<T>[] {
    return this.#model.entries(key).filter(isShown);
  }

  #set(session?: EditorSession<T>): void {
    this.#session = session;
    this.#onChange();
  }

  /**
   * Commits the draft with `change`, storing the condition by name. It modifies the edited
   * entry, else adds.
   */
  #commit(session: EditorSession<T>, change: Partial<BaseFilterExpression<T>>): void {
    const draft = { ...session.draft, ...change } as FilterExpression<T>;
    const { name } = draft.condition as FilterOperation<T>;
    const candidate = { ...draft, condition: name } as FilterExpression<T>;

    const editing = this.#editing;
    const entry = this.#writer.filterWithEvent(candidate, editing ? 'modify' : 'add', editing);

    // Canceled: the draft keeps the edit, so the next commit includes it.
    if (!entry) {
      this.#set({ ...session, draft });
      return;
    }

    // The draft follows the stored entry. An unresolved one keeps the draft's edits.
    this.#set(isShown(entry) ? draftOf(session.column, entry) : { ...session, draft, entry });
  }
}
