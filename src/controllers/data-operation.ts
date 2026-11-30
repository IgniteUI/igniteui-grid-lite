import type { GridHost } from '../internal/types.js';
import { filterRecords } from '../operations/filter.js';
import { sortRecords } from '../operations/sort.js';
import type { Query } from './model.js';

class DataOperationsController<T extends object> {
  constructor(protected host: GridHost<T>) {}

  public async apply(data: T[], query: Query<T>) {
    // A hook, when configured, replaces the built-in operation.
    const { filter, sort } = this.host.dataPipelineConfiguration ?? {};

    const filtered = filter
      ? await filter({ data, grid: this.host, type: 'filter' })
      : filterRecords(data, query.filtering);

    return sort
      ? await sort({ data: filtered, grid: this.host, type: 'sort' })
      : sortRecords(filtered, query.sorting);
  }
}

function createDataOperationsController<T extends object>(
  host: GridHost<T>
): DataOperationsController<T> {
  return new DataOperationsController<T>(host);
}

export type { DataOperationsController };
export { createDataOperationsController };
