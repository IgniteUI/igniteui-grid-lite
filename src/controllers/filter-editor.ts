import type { ColumnConfiguration, Keys } from '../internal/types.js';
import {
  getFilterOperandsFor,
  isNumber,
  resolveCondition,
  visibleColumns,
} from '../internal/utils.js';
import type {
  BaseFilterExpression,
  FilterExpression,
  FilterOperation,
} from '../operations/filter/types.js';
import type { FilterEventType } from './filter.js';
import type { FilterEntry, GridModel } from './model.js';

/** A resolved entry: the filter row shows only these. */
export type ShownEntry<T> = Required<FilterEntry<T>>;

function isShown<T>(entry: FilterEntry<T>): entry is ShownEntry<T> {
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

/** The expression being edited, without its term. */
type Draft<T> = Omit<BaseFilterExpression<T>, 'condition' | 'searchTerm'> & {
  condition: FilterOperation<any>;
};

/** The open editor. */
export interface EditorSession<T extends object> {
  readonly column: ColumnConfiguration<T>;
  readonly draft: Draft<T>;
  /** What the input shows. A commit parses the term from it. */
  readonly text: string;
  /** Without one, the next commit adds. */
  readonly entry?: FilterEntry<T>;
}

/** What the filter row can do. */
interface FilterEditorActions<T extends object> {
  open(key: Keys<T>, entry?: ShownEntry<T>): void;
  close(): void;
  edit(entry: ShownEntry<T>): void;
  input(text: string): void;
  condition(name: string): void;
  next(): void;
  toggleCriteria(entry: ShownEntry<T>): void;
  remove(entry: FilterEntry<T>): void;
  removeAll(): void;
}

/** What the filter row renders. */
export interface FilterEditorState<T extends object> {
  readonly columns: ColumnConfiguration<T>[];
  /** Resolved entries per column, in the order given. */
  readonly entries: ReadonlyMap<Keys<T>, readonly ShownEntry<T>[]>;
  /** Undefined while closed. */
  readonly open?: EditorSession<T>;
  readonly actions: FilterEditorActions<T>;
}

/** A new draft on the column's first condition, or one holding `entry`. */
function sessionFor<T extends object>(
  column: ColumnConfiguration<T>,
  entry?: ShownEntry<T>
): EditorSession<T> {
  if (!entry) {
    const condition = Object.values(getFilterOperandsFor(column))[0];
    return { column, draft: { key: column.field, condition }, text: '' };
  }

  const { searchTerm, ...expression } = entry.expression;
  const draft = { ...expression, condition: entry.resolved.condition };

  return { column, draft, text: String(searchTerm ?? ''), entry };
}

function sameItems(a: unknown[], b: unknown[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

/** Number columns parse. Empty or not a number: `undefined`. */
function parseTerm<T extends object>(column: ColumnConfiguration<T>, text: string): unknown {
  if (column.dataType !== 'number') {
    return text || undefined;
  }

  const value = Number.parseFloat(text);
  return isNumber(value) ? value : undefined;
}

/** The filter row's editing session. No DOM. See `filter-editor.spec.md`. */
export class FilterEditor<T extends object> implements FilterEditorActions<T> {
  readonly #model: GridModel<T>;
  readonly #writer: FilterWriter<T>;
  readonly #onChange: () => void;

  /** Replaced on each change: `state` compares it by identity. */
  #session?: EditorSession<T>;

  #state?: FilterEditorState<T>;
  #builtFrom: unknown[] = [];

  constructor(model: GridModel<T>, writer: FilterWriter<T>, onChange: () => void) {
    this.#model = model;
    this.#writer = writer;
    this.#onChange = onChange;
  }

  /** The open column, if any. */
  public get column(): Keys<T> | undefined {
    return this.#current?.column.field;
  }

  /**
   * A new object only when the session, the columns, the filters or their entries changed.
   * Equal filters set again keep the query but replace the entries.
   */
  public get state(): FilterEditorState<T> {
    const session = this.#current;
    const { columns, query } = this.#model;
    const groups = query.filtering.map(({ key }) => [key, this.#shown(key)] as const);
    const parts = [session, columns, query.filtering, ...groups.flatMap(([, shown]) => shown)];

    if (this.#state && sameItems(parts, this.#builtFrom)) {
      return this.#state;
    }

    this.#builtFrom = parts;
    this.#state = Object.freeze({
      columns,
      entries: new Map(groups),
      open: session && this.#openOf(session),
      actions: this,
    });

    return this.#state;
  }

  public open(key: Keys<T>, entry?: ShownEntry<T>): void {
    const column = this.#filterable(key);

    if (!column) {
      return;
    }

    this.#set(sessionFor(column, entry));
  }

  /** A header click moves an open editor to a filterable column, with a new draft. */
  public move(key?: Keys<T>): void {
    if (!this.#current) {
      return;
    }

    const column = this.#filterable(key);

    if (!column) {
      return;
    }

    this.#set(sessionFor(column));
  }

  public close(): void {
    if (!this.#current) {
      return;
    }

    this.#set(undefined);
  }

  public edit(entry: ShownEntry<T>): void {
    const session = this.#current;

    if (!session) {
      return;
    }

    this.#set(sessionFor(session.column, entry));
  }

  /** A term adds, or modifies the edited entry. No term removes the edited entry. */
  public input(text: string): void {
    const session = this.#current;

    if (!session) {
      return;
    }

    const typed = { ...session, text };
    const term = parseTerm(session.column, text);

    if (term !== undefined) {
      this.#commit(typed, term);
      return;
    }

    const entry = this.#entryOf(session);
    this.#set(typed);

    if (entry) {
      this.#writer.removeExpression(entry);
    }
  }

  /** Commits with a term or a unary condition. Unknown names do nothing. */
  public condition(name: string): void {
    const session = this.#current;
    const condition = session && resolveCondition(session.column, name);

    if (!(session && condition)) {
      return;
    }

    const changed = { ...session, draft: { ...session.draft, condition } };
    const term = parseTerm(session.column, session.text);

    if (term === undefined && !condition.unary) {
      this.#set(changed);
      return;
    }

    this.#commit(changed, term);
  }

  public next(): void {
    const session = this.#current;

    if (!session) {
      return;
    }

    this.#set(sessionFor(session.column));
  }

  /** The edited entry's draft follows, keeping the toggle. */
  public toggleCriteria(entry: ShownEntry<T>): void {
    const editing = this.#sessionOn(entry);

    const criteria = entry.resolved.criteria === 'and' ? 'or' : 'and';
    const toggled = { ...entry.expression, criteria } as FilterExpression<T>;
    const committed = this.#writer.filterWithEvent(toggled, 'modify', entry);

    if (!(editing && committed && isShown(committed))) {
      return;
    }

    this.#follow(editing, committed);
  }

  public remove(entry: FilterEntry<T>): void {
    const editing = this.#sessionOn(entry);

    this.#writer.removeExpression(entry);

    if (editing) {
      this.#set(sessionFor(editing.column));
    }
  }

  public removeAll(): void {
    const session = this.#current;

    if (!session) {
      return;
    }

    this.#writer.removeAllExpressions(session.column.field);
  }

  /**
   * The session on its column's current configuration. It ends once the column can't be
   * filtered. No `onChange`: the column change already re-renders the grid.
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
  #entryOf(session: EditorSession<T>): FilterEntry<T> | undefined {
    const { entry } = session;
    return entry && this.#model.has(entry) ? entry : undefined;
  }

  /** The session, while it edits `entry`. */
  #sessionOn(entry: FilterEntry<T>): EditorSession<T> | undefined {
    const session = this.#current;
    return session && this.#entryOf(session) === entry ? session : undefined;
  }

  /** The column, while visible and filterable. */
  #filterable(key?: Keys<T>): ColumnConfiguration<T> | undefined {
    return visibleColumns(this.#model.columns).find(
      (column) => column.field === key && column.filterable
    );
  }

  #shown(key: Keys<T>): readonly ShownEntry<T>[] {
    return Object.freeze(this.#model.entries(key).filter(isShown));
  }

  #openOf(session: EditorSession<T>): EditorSession<T> {
    const draft = Object.freeze({ ...session.draft });
    return Object.freeze({ ...session, draft, entry: this.#entryOf(session) });
  }

  #set(session?: EditorSession<T>): void {
    this.#session = session;
    this.#onChange();
  }

  /** The draft takes the stored values. The input keeps its text. */
  #follow(session: EditorSession<T>, entry: ShownEntry<T>): void {
    this.#set({ ...sessionFor(session.column, entry), text: session.text });
  }

  /** Stores the condition by name. Modifies the edited entry, else adds. */
  #commit(session: EditorSession<T>, term: unknown): void {
    const { draft } = session;
    const { name } = draft.condition;
    const expression = term === undefined ? { ...draft } : { ...draft, searchTerm: term };
    const candidate = { ...expression, condition: name } as FilterExpression<T>;

    const editing = this.#entryOf(session);
    const entry = this.#writer.filterWithEvent(candidate, editing ? 'modify' : 'add', editing);

    // Canceled: the session keeps the edit, so the next commit includes it.
    if (!entry) {
      this.#set(session);
      return;
    }

    // An unresolved entry keeps the draft's own values.
    if (!isShown(entry)) {
      this.#set({ ...session, entry });
      return;
    }

    this.#follow(session, entry);
  }
}
