import DataOperation from './base.js';
import type { ResolvedFilter, ResolvedFilterGroup } from './filter/types.js';

export default class FilterDataOperation<T extends object> extends DataOperation<T> {
  protected resolveFilter(record: T, expr: ResolvedFilter<T>) {
    return expr.condition.logic(
      this.resolveValue(record, expr.key),
      expr.searchTerm,
      expr.caseSensitive
    );
  }

  protected matchTree(record: T, ors: ResolvedFilter<T>[], ands: ResolvedFilter<T>[]): boolean {
    if (ors.some((expr) => this.resolveFilter(record, expr))) {
      return true;
    }

    // No ANDs: the ORs decide alone (`every([])` is true).
    if (ands.length === 0) {
      return ors.length === 0;
    }

    return ands.every((expr) => this.resolveFilter(record, expr));
  }

  /** `groups` hold resolved expressions only: one per filtered column, never empty. */
  public apply(data: T[], groups: ResolvedFilterGroup<T>[]): T[] {
    if (groups.length === 0) {
      return data;
    }

    return data.filter((record) =>
      groups.every(({ ors, ands }) => this.matchTree(record, ors, ands))
    );
  }
}
