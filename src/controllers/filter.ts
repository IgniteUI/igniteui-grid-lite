import type IgcFilterRow from '../components/filter-row.js';
import type { IgcFilteredEvent, IgcFilteringEvent } from '../components/grid.js';
import type { ColumnConfiguration, Keys } from '../internal/types.js';
import { getFilterOperandsFor } from '../internal/utils.js';
import type { FilterExpression } from '../operations/filter/types.js';
import type { GridDOMController } from './dom.js';
import type { FilterEntry } from './model.js';
import type { StateController } from './state.js';

type FilterEventType = IgcFilteringEvent<object>['type'];

/** Filter row actions: the events and the editor defaults. State lives in the model. */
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

  public get filterRow(): IgcFilterRow<T> | null {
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

  /** A column's filter expressions, as given. */
  #expressionsOf(key: Keys<T>) {
    return this.#model.filtering.filter((expr) => expr.key === key);
  }

  public setActiveColumn(column?: ColumnConfiguration<T>) {
    const filterRow = this.filterRow;

    if (!(column?.filterable && filterRow?.active)) {
      return;
    }

    filterRow.column = column;
    filterRow.expression = this.getDefaultExpression(column);

    // The header row marks the filtered column.
    this._stateController.updateObservers();
  }

  public getDefaultExpression(column: ColumnConfiguration<T>) {
    return {
      key: column.field,
      condition: Object.values(getFilterOperandsFor(column))[0],
      caseSensitive: Boolean(column.filteringCaseSensitive),
      criteria: 'and',
    } as unknown as FilterExpression<T>;
  }

  /**
   * Emits `filtering`. If not canceled: commits, then emits `filtered` once the pipeline
   * settles. Returns what the commit returns, or `undefined` when canceled.
   */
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

    // HACK: a large scrollTop plus a heavy filter broke the scroll position. Reset it.
    this._dom.resetScrollPosition();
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
   * Emits `filtering` for `expression` and, if not canceled, commits it: into `entry`,
   * or as a new expression.
   *
   * @remarks
   * `expression` is a candidate copy: a canceled event leaves the stored state untouched.
   * Synchronous, so the filter row links its draft before the next keystroke.
   *
   * @returns The entry now holding `expression`, or `undefined` when canceled.
   */
  public filterWithEvent(
    expression: FilterExpression<T>,
    type: FilterEventType,
    entry?: FilterEntry<T>
  ): FilterEntry<T> | undefined {
    return this.#applyWithEvents(expression.key, [expression], type, () =>
      entry ? this.#modify(entry, expression) : this.#append(expression)
    );
  }

  #modify(entry: FilterEntry<T>, expression: FilterExpression<T>) {
    this.#model.modify(entry, expression);
    return entry;
  }

  /** Appends `expression` and returns its new entry. A listener may have changed its key. */
  #append(expression: FilterExpression<T>) {
    const known = new Set(this.#model.entries(expression.key));

    this.#model.filter([expression], 'append');
    return this.#model.entries(expression.key).find((entry) => !known.has(entry));
  }
}
