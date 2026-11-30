import type IgcFilterRow from '../components/filter-row.js';
import type { IgcFilteredEvent, IgcFilteringEvent } from '../components/grid.js';
import type { ColumnConfiguration, Keys } from '../internal/types.js';
import { getFilterOperandsFor } from '../internal/utils.js';
import type { FilterExpression } from '../operations/filter/types.js';
import type { GridDOMController } from './dom.js';
import type { FilterEntry } from './model.js';
import type { StateController } from './state.js';

export type FilterEventType = IgcFilteringEvent<object>['type'];

/** Filter row events and defaults. State lives in the model. */
export class FilterController<T extends object> {
  private readonly _stateController: StateController<T>;
  private readonly _dom: GridDOMController<T>;

  constructor(state: StateController<T>, dom: GridDOMController<T>) {
    this._stateController = state;
    this._dom = dom;
  }

  public get host() {
    return this._stateController.host;
  }

  get #filterRow(): IgcFilterRow<T> | null {
    return this._dom.filterRow;
  }

  get #model() {
    return this._stateController.model;
  }

  #emitFilteringEvent(key: Keys<T>, expressions: FilterExpression<T>[], type: FilterEventType) {
    return this.host.emitEvent('filtering', {
      detail: { key, expressions, type },
      cancelable: true,
    });
  }

  #emitFilteredEvent(detail: IgcFilteredEvent<T>) {
    return this.host.emitEvent('filtered', { detail });
  }

  /** As given. */
  #expressionsOf(key: Keys<T>) {
    return this.#model
      .entries(key)
      .map((entry) => ({ ...entry.expression }) as FilterExpression<T>);
  }

  public setActiveColumn(column?: ColumnConfiguration<T>) {
    const filterRow = this.#filterRow;

    if (!(column?.filterable && filterRow?.active)) {
      return;
    }

    filterRow.column = column;
    filterRow.expression = this.getDefaultExpression(column);
  }

  /** The column whose filter editor is open, if any. */
  public get editorColumn(): Keys<T> | undefined {
    return this.#filterRow?.editorColumn;
  }

  /** The editor opened, closed or moved: the grid passes its column to the header row. */
  public editorChanged(): void {
    this.host.requestUpdate();
  }

  /** A new draft on the column's first condition. Omitted options follow the column. */
  public getDefaultExpression(column: ColumnConfiguration<T>) {
    return {
      key: column.field,
      condition: Object.values(getFilterOperandsFor(column))[0],
    } as unknown as FilterExpression<T>;
  }

  /** Unless `filtering` is canceled: commits, then emits `filtered` once settled. */
  #applyWithEvents<R>(
    key: Keys<T>,
    expressions: FilterExpression<T>[],
    type: FilterEventType,
    commit: () => R
  ): R | undefined {
    if (!this.#emitFilteringEvent(key, expressions, type)) {
      return undefined;
    }

    const result = commit();
    this.#emitWhenSettled(key);

    return result;
  }

  async #emitWhenSettled(key: Keys<T>) {
    await this.host._pipelineComplete;
    this.#emitFilteredEvent({ key, state: this.#expressionsOf(key) });
  }

  public removeAllExpressions(key: Keys<T>): void {
    this.#applyWithEvents(key, this.#expressionsOf(key), 'remove', () =>
      this.#model.clear('filter', key)
    );
  }

  public removeExpression(entry: FilterEntry<T>): void {
    const { expression } = entry;

    this.#applyWithEvents(
      expression.key,
      [{ ...expression } as FilterExpression<T>],
      'remove',
      () => this.#model.remove(entry)
    );
  }

  /**
   * Commits `expression` into `entry`, or as a new one, unless `filtering` is canceled.
   * Synchronous: the filter row links its draft before the next keystroke.
   *
   * @returns The entry holding `expression`, or `undefined` when canceled.
   */
  public filterWithEvent(
    expression: FilterExpression<T>,
    type: FilterEventType,
    entry?: FilterEntry<T>
  ): FilterEntry<T> | undefined {
    return this.#applyWithEvents(expression.key, [expression], type, () =>
      this.#commit(expression, entry)
    );
  }

  /** Into `entry` while it is stored, else as a new entry. */
  #commit(expression: FilterExpression<T>, entry?: FilterEntry<T>): FilterEntry<T> {
    if (entry && this.#model.has(entry)) {
      this.#model.modify(entry, expression);
      return entry;
    }

    return this.#model.filter([expression], 'append')[0];
  }
}
