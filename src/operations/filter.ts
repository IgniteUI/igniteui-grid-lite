import { resolveFieldValue } from '../internal/utils.js';
import type { ResolvedFilter, ResolvedFilterGroup } from './filter/types.js';

function resolveFilter<T>(record: T, expr: ResolvedFilter<T>) {
  return expr.condition.logic(
    resolveFieldValue(record, expr.key),
    expr.searchTerm,
    expr.caseSensitive
  );
}

function matchTree<T>(record: T, ors: ResolvedFilter<T>[], ands: ResolvedFilter<T>[]): boolean {
  if (ors.some((expr) => resolveFilter(record, expr))) {
    return true;
  }

  // No ANDs: the ORs decide alone (`every([])` is true).
  if (ands.length === 0) {
    return ors.length === 0;
  }

  return ands.every((expr) => resolveFilter(record, expr));
}

/** Keeps the records every group matches. One group per filtered column, never empty. */
export function filterRecords<T>(data: T[], groups: ResolvedFilterGroup<T>[]): T[] {
  if (groups.length === 0) {
    return data;
  }

  return data.filter((record) => groups.every(({ ors, ands }) => matchTree(record, ors, ands)));
}
