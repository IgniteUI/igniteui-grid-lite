import type { ColumnConfiguration } from '../internal/types.js';
import type { SortingDirection, SortingExpression } from '../operations/sort/types.js';
import type { StateController } from './state.js';

/** Tri-state cycle: ascending -> descending -> none -> ascending. */
const NEXT_DIRECTION: Record<SortingDirection, SortingDirection> = {
  ascending: 'descending',
  descending: 'none',
  none: 'ascending',
};

/** Header click sorting: the direction cycle, the sort mode and the events. State lives in the model. */
export class SortController<T extends object> {
  constructor(protected _state: StateController<T>) {}

  protected get host() {
    return this._state.host;
  }

  get #isMultipleSort() {
    return this.host.sortingOptions.mode === 'multiple';
  }

  #emitSortingEvent(detail: SortingExpression<T>) {
    return this.host.emitEvent('sorting', { detail, cancelable: true });
  }

  #emitSortedEvent(detail: SortingExpression<T>) {
    return this.host.emitEvent('sorted', { detail });
  }

  public async sortFromHeaderClick(column: ColumnConfiguration<T>) {
    const expression = this.prepareExpression(column);

    if (!this.#emitSortingEvent(expression)) {
      return;
    }

    // Single mode: the clicked column replaces any other sort.
    this._state.model.sort([expression], this.#isMultipleSort ? 'merge' : 'replace');

    await this.host._pipelineComplete;
    this.#emitSortedEvent(expression);
  }

  /**
   * Returns the expression the next header click on `column` would apply: the stored
   * one, as given, with the next direction.
   *
   * @remarks
   * A candidate copy. The stored state changes only on commit.
   */
  public prepareExpression(column: ColumnConfiguration<T>): SortingExpression<T> {
    const stored = this._state.model.sorting.find((expr) => expr.key === column.field);

    if (!stored) {
      return { key: column.field, direction: 'ascending' } as SortingExpression<T>;
    }

    return { ...stored, direction: NEXT_DIRECTION[stored.direction] };
  }
}
