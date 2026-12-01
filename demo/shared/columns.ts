import { html } from 'lit';
import type { ColumnConfiguration } from '../../src/index.js';

/** For narrow columns: IDs, avatars. */
export const NARROW_WIDTH = '6rem';

/** A column element bound to every property of `column`. */
export function renderColumn<T extends object>(column: ColumnConfiguration<T>) {
  return html`
    <igc-grid-lite-column
      .field=${column.field}
      .dataType=${column.dataType}
      .header=${column.header}
      .width=${column.width}
      .hidden=${column.hidden}
      .resizable=${column.resizable}
      .sortable=${column.sortable}
      .sortingCaseSensitive=${column.sortingCaseSensitive}
      .sortConfiguration=${column.sortConfiguration}
      .filterable=${column.filterable}
      .filteringCaseSensitive=${column.filteringCaseSensitive}
      .cellTemplate=${column.cellTemplate}
      .headerTemplate=${column.headerTemplate}
      .formatter=${column.formatter}
      .formatOptions=${column.formatOptions}
    ></igc-grid-lite-column>
  `;
}

/** Sortable, filterable and resizable unless `column` says otherwise. */
export function interactive<T extends object>(
  column: ColumnConfiguration<T>
): ColumnConfiguration<T> {
  return { sortable: true, filterable: true, resizable: true, ...column };
}
