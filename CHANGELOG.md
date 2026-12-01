# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

> **Note:** This project is currently in initial development (0.0.x versions). Until version 1.0.0 is released, the public API is not considered stable and breaking changes may occur in any release without following semantic versioning conventions.

## [Unreleased]

### Added

- Body rows expose the `odd`, `even` and `last` custom states: `igc-grid-lite::part(row):state(even)`. Document rules beat the row's `:hover`: restyle stripe colors through the `--ig-grid-row-odd-*` and `--ig-grid-row-even-*` tokens instead. [#94](https://github.com/IgniteUI/igniteui-grid-lite/issues/94)
- `IgcGridLiteRow.last`: whether the row renders the last data record. Set by the grid. [#94](https://github.com/IgniteUI/igniteui-grid-lite/issues/94)
- Column `formatter(value, record)`: turns a cell value into the text the cell shows.
- Column `formatOptions` (`format-options` attribute, JSON): `Intl.NumberFormat` options for `number` columns, e.g. `format-options='{"style":"currency","currency":"USD"}'`. `formatter` takes precedence.
- Sorting and filtering use the raw value, not the formatted text: `'US'` shown as `'United States'` does not match the filter term `'United'`.
- Grid `locale`: the locale of `formatOptions`. Without it the grid follows the Ignite UI global locale: the last `setCurrentI18n` or `<html lang>` change, `en-US` by default.
- `formattedValue` in the cell template context and on `IgcGridLiteCell`: the formatted text, next to the raw `value`.
- `igniteui-i18n-core` is a direct dependency.
- Grid `loading`: a scrim with a circular progress over the body. Remote data hooks show it on their own: at once over no rows, else after a moment. The `loading` slot replaces the progress. Style it through `::part(loading)` and `:state(loading)`. The grid sets `aria-busy` meanwhile.
- Empty state: "No records", or "No matching records" when filters match nothing, in a polite live region. The `empty` and `no-matches` slots replace the text; `no-matches` falls back to `empty`. Style it through `::part(empty)`, `:state(empty)` and `:state(no-matches)`.

### Changed

- Cells without a template show `String(value)`: an array value shows `1,2`, not `12`.
- With no rows, `aria-rowcount` counts the message row.
- **BREAKING:** `sortingExpressions`, `filterExpressions` and the `sorting`, `filtering` and `filtered` event payloads return expressions as given. A `'contains'` condition reads back as `'contains'`, not as the operation. Omitted `caseSensitive`, `comparer` and `criteria` read back as `undefined`.
- Column changes that leave sorting and filtering unaffected (width, visibility, header, templates), and setting the same expressions again, no longer re-run the data pipeline or the remote data hooks.
- Filters created in the filter row store their condition by name (`'contains'`) and follow the column's `filteringCaseSensitive`, like filters set through the API.
- The scroll position resets whenever the applied filters change, including `clearFilter` and column changes that affect filtering, and no longer on writes that leave them unchanged.
- **BREAKING:** The header's `state` property is removed, so header templates can no longer read the grid state through `ctx.parent.state`.
- Headers, and their templates, re-render only when their column, sort, sort mode, resize or filter-editor state changes. Other headers no longer re-render on each pointer move of a resize.
- The filter row re-renders only when its editor, the filters or the columns change. Sorting no longer re-renders it.
- Activating a cell no longer re-renders the grid itself.
- **BREAKING:** `IgcGridLiteRow.activeNode` is replaced by `activeColumn`: the active column's key on the active row, `undefined` on the others.
- A grid removed from the page and added back keeps its active cell.

### Deprecated

- `SortState`: no longer used by the grid. Read `sortingExpressions` instead.

### Fixed

- Body rows drew no dividers and ignored the even-row tokens. The `igc-grid-lite::part(row) { border-block-end: … }` workaround can be removed. [#94](https://github.com/IgniteUI/igniteui-grid-lite/issues/94)
- Column property changes after the first render did not reach the grid when the columns upgraded before it. [#95](https://github.com/IgniteUI/igniteui-grid-lite/issues/95)
- Filter expressions set after the first render for a column not configured yet were dropped. They now apply when the column arrives.
- Sorting expressions set after the first render, before their column, ignored the column `sortConfiguration.comparer` and `sortingCaseSensitive`.
- Changing a column's `dataType`, comparer or case sensitivity did not update existing expressions that omit those options.
- A filter condition the column's data type does not offer broke the data pipeline and the filter row. It is now kept without effect, with a console warning.
- With remote data hooks, `sorted` and `filtered` could fire with a stale `dataView` when a newer sort or filter started before their result arrived. They now wait for the latest result.
- Picking a unary condition (`empty`, `true`, ...) in the filter row before typing a term fired `filtering` with `type: 'modify'`, although it adds a filter. It now fires `'add'`.
- After `filtering` was canceled while typing, the filter row dropped the typed term, so a later condition change committed a filter without it. A canceled edit now stays in the editor and goes into the next commit.
- The filter row's editor stayed open on a column that was hidden, removed or made non-filterable. It now closes.
- Picking a unary condition after clearing the filter row's input stored the cleared term with it.
- Removing a filter chip other than the edited one left focus on nothing. Focus now returns to the input.
- ArrowUp, ArrowDown, Home and End kept a hidden or removed active column, so no cell showed as active and focus was lost. They now land on the first visible column, as ArrowLeft and ArrowRight do.
- ArrowLeft and ArrowRight did nothing visible while the active row was scrolled out of view: nothing scrolled and nothing took focus. ArrowUp, ArrowDown, Home and End left a cell scrolled out horizontally off screen. Every key now scrolls the active cell into view.
- After filtering left fewer rows than the active row index, ArrowLeft and ArrowRight kept that row, so no cell showed as active. They now move to the last row, as the other keys do.
- `navigateTo(row, { activate: true })` without a column kept a hidden or removed active column, so no cell showed as active. It now uses the first visible column.
- A key press still scrolling to its cell could scroll back after a later `navigateTo` call.

## [0.12.0] - 2026-11-16

### Changed

- Updated `igniteui-webcomponents` to 7.5.0.

### Fixed

- `sortingExpressions` set before the first render ignored the column `sortConfiguration.comparer` and `sortingCaseSensitive`, and stored `direction: 'none'` as a sort. [#86](https://github.com/IgniteUI/igniteui-grid-lite/issues/86)
- `filterExpressions` set before the first render, after `columns`, were not applied. [#90](https://github.com/IgniteUI/igniteui-grid-lite/pull/90)

## [0.11.0] - 2026-09-25

### Changed

- Row virtualization uses `igc-virtual-scroll` from `igniteui-webcomponents` instead of `@lit-labs/virtualizer`. Fewer off-screen rows render. The `@lit-labs/virtualizer` dependency is removed.
  - Benchmark against 0.10.0: 10,000 rows and 20 columns in an 800px-tall grid, headless Chromium, median of 5 runs. Figures are for plain cells. With a cell template (a badge, a bar and a formatted value per cell), the gains are equal or larger.
    - Smooth scrolling (40px per frame) holds 60 fps instead of 30 fps. Frames over 20 ms dropped from 270 of 300 to 2, and main-thread time from 9.8 s to 4.8 s.
    - Jumping to distant scroll positions is 8x faster: 40 jumps take 2.1 s instead of 17.9 s (with a cell template, 2.7 s instead of 26 s).
    - Sorting is 8x faster: 6 sorts take 0.3 s instead of 2.5 s (with a cell template, 12x: 0.31 s instead of 3.7 s).
- Updated `igniteui-webcomponents` to 7.4.1.

## [0.10.0] - 2026-08-26

### Added

- Full ARIA grid pattern through `ElementInternals`: roles, row and column counts and indices, `aria-sort`, and `aria-selected`. The filter row is exposed as a second header row. [#79](https://github.com/IgniteUI/igniteui-grid-lite/pull/79)
- Keyboard navigation and click activation set DOM focus on the active cell. Screen readers announce the cell. [#79](https://github.com/IgniteUI/igniteui-grid-lite/pull/79)
- Public `columns` setter. [#78](https://github.com/IgniteUI/igniteui-grid-lite/pull/78)

### Deprecated

- The positional `navigateTo(row, column?, activate?)` arguments. Use `navigateTo(row, options)` instead. [#79](https://github.com/IgniteUI/igniteui-grid-lite/pull/79)

### Changed

- Navigation without a column keeps the current column. [#79](https://github.com/IgniteUI/igniteui-grid-lite/pull/79)
- Cell activation updates only the two affected rows, not all visible rows. [#79](https://github.com/IgniteUI/igniteui-grid-lite/pull/79)
- Faster rendering: rows reuse cells across column changes, sorting shares one collator, and a `ResizeObserver` drives the scrollbar offset. [#78](https://github.com/IgniteUI/igniteui-grid-lite/pull/78)

### Fixed

- Filters with only OR expressions matched every record. [#78](https://github.com/IgniteUI/igniteui-grid-lite/pull/78)
- String filter conditions crashed on `null` or `undefined` cell values. [#78](https://github.com/IgniteUI/igniteui-grid-lite/pull/78)
- The cancelable `sorting` and `filtering` events fire before the state changes, so listeners can cancel or modify the expression. The `sorted` and `filtered` events fire after the data view updates. [#78](https://github.com/IgniteUI/igniteui-grid-lite/pull/78)
- Concurrent asynchronous data pipeline runs could apply results out of order. [#78](https://github.com/IgniteUI/igniteui-grid-lite/pull/78)
- Declarative columns nested in a wrapping element no longer drop their sibling columns. [#78](https://github.com/IgniteUI/igniteui-grid-lite/pull/78)
- Navigation state is kept per grid instance, skips hidden columns, and no longer produces invalid row indices. [#78](https://github.com/IgniteUI/igniteui-grid-lite/pull/78)
- Filter expressions with conditions that match no column are skipped. [#79](https://github.com/IgniteUI/igniteui-grid-lite/pull/79)

## [0.9.0] - 2026-07-09

### Changed

- Improved sort and filter performance for large data sets by precomputing sort keys and filter expression trees. [#63](https://github.com/IgniteUI/igniteui-grid-lite/pull/63)
- Updated body cell and row theming to use the latest `igniteui-theming` variables and bumped `igniteui-theming` to `27.3.0`. [#66](https://github.com/IgniteUI/igniteui-grid-lite/pull/66)

### Fixed

- Body cell and row border styles now use the correct theme variables across default, odd, even, hover, and active states. [#66](https://github.com/IgniteUI/igniteui-grid-lite/pull/66)

## [0.8.0] - 2026-05-27

### Added

- Filtering row input enhancements with updated styles and refactored common logic. [#54](https://github.com/IgniteUI/igniteui-grid-lite/pull/54)

### Changed

- Updated `igniteui-webcomponents` to 7.2.0 and other dependencies. [#65](https://github.com/IgniteUI/igniteui-grid-lite/pull/65), [#64](https://github.com/IgniteUI/igniteui-grid-lite/pull/64)
- Updated Node.js engine requirement to 22+. [#65](https://github.com/IgniteUI/igniteui-grid-lite/pull/65)

## [0.7.1] - 2026-04-01

### Fixed

- `filterExpressions` and `sortExpressions` property setters now replace the existing state instead of being additive. [#60](https://github.com/IgniteUI/igniteui-grid-lite/pull/60)
- Setting initial filter/sort state without column configuration no longer crashes. [#55](https://github.com/IgniteUI/igniteui-grid-lite/pull/55)
- Adopted styles are now correctly applied on connected callback. [#58](https://github.com/IgniteUI/igniteui-grid-lite/pull/58)

## [0.7.0] - 2026-03-24

### Changed

- Bumped `igniteui-webcomponents` dependency to `7.1.0`. [#53](https://github.com/IgniteUI/igniteui-grid-lite/pull/53)

## [0.6.0] - 2026-02-25

### Added

- Updated theming and component size handling across grid styles. [#45](https://github.com/IgniteUI/igniteui-grid-lite/pull/45)

### Changed

- Bumped `igniteui-webcomponents` dependency to `7.0.0`. [#49](https://github.com/IgniteUI/igniteui-grid-lite/pull/49)


## [0.5.0] - 2026-02-17

### Added
- Added `adopt-root-styles` property for adopting document-level styles into shadow DOM when using cell and header templates. [#46](https://github.com/IgniteUI/igniteui-grid-lite/pull/46)

## [0.4.0] - 2026-01-29

### Added

- Added `navigateTo(row, column?, activate?)` API for programmatic navigation/scrolling. [#27](https://github.com/IgniteUI/igniteui-grid-lite/pull/27)
- Support for nested field paths (dot notation) in column `field` (e.g. `address.city`). [#28](https://github.com/IgniteUI/igniteui-grid-lite/pull/28)
- Unified theming with latest `igniteui-webcomponents` implementation with support for scoped theme provider. [#36](https://github.com/IgniteUI/igniteui-grid-lite/pull/36)

### Changed
- Add defaults for generic type params on main types, making specifying those optional [#43](https://github.com/IgniteUI/igniteui-grid-lite/pull/43)

### Fixed

- Cell text ellipsis styling. [#24](https://github.com/IgniteUI/igniteui-grid-lite/pull/24)
- Improve local cell detection logic [#40](https://github.com/IgniteUI/igniteui-grid-lite/pull/40)
- Column `data-type` attribute name. [#33](https://github.com/IgniteUI/igniteui-grid-lite/pull/33)
- Virtualizer layout measurement/rendering under scale transform. [#30](https://github.com/IgniteUI/igniteui-grid-lite/pull/30)
- Declarative columns are now detected even when nested inside a wrapping element. [#35](https://github.com/IgniteUI/igniteui-grid-lite/pull/35)
- Theming controller cleanup on disconnect. [#31](https://github.com/IgniteUI/igniteui-grid-lite/pull/31)

## [0.3.1] - 2025-12-12

### Changed

- **BREAKING:** Removed `updateColumns` method as declarative columns can be updated directly now.

## [0.3.0] - 2025-12-11

### Changed

- **BREAKING:** Column properties have been renamed:
  - `key` → `field` - The field from the data that the column references
  - `type` → `dataType` - The data type of the column's values
  - `headerText` → `header` - The header text of the column

## [0.2.0] - 2025-12-10

### Changed

- **BREAKING:** Column `sort` and `filter` properties have been replaced with separate boolean and configuration properties:
  - `sort` → `sortable` (boolean) + `sortingCaseSensitive` (boolean) + `sortConfiguration` (object with `comparer` option)
  - `filter` → `filterable` (boolean) + `filteringCaseSensitive` (boolean)

- **BREAKING:** Removed `ColumnFilterConfiguration` type. Use `filteringCaseSensitive` boolean property directly on the column.

## [0.1.0] - 2025-12-10

### Changed

- **BREAKING:** Column configuration is now declarative using `<igc-grid-lite-column>` elements instead of the `columns` property.
  The `columns` property is now read-only and returns the current column configuration.

  Before:

  ```html
  <igc-grid-lite .data=${data} .columns=${columns}></igc-grid-lite>
  ```

  ```ts
  const columns: ColumnConfiguration<User>[] = [
    { key: 'id', headerText: 'User ID', type: 'number', filterable: true, sortable: true },
    { key: 'name', filterable: true, sortable: true },
  ];
  ```

  After:

  ```html
  <igc-grid-lite .data=${data}>
    <igc-grid-lite-column
      key="id"
      header-text="User ID"
      type="number"
      filterable
      sortable
    ></igc-grid-lite-column>
    <igc-grid-lite-column
      key="name"
      filterable
      sortable
    ></igc-grid-lite-column>
  </igc-grid-lite>
  ```

- **BREAKING:** Renamed `GridSortConfiguration` type to `GridLiteSortingOptions`.
- **BREAKING:** Renamed `IgcGridLite.sortConfiguration` property to `sortingOptions`.
- **BREAKING:** Renamed `IgcGridLite.sortExpressions` property to `sortingExpressions`.
- **BREAKING:** Renamed `SortExpression` type to `SortingExpression`.
- **BREAKING:** Renamed `BaseSortExpression` type to `BaseSortingExpression`.
- **BREAKING:** `GridLiteSortingOptions.multiple` boolean property has been replaced with `mode` property that accepts `'single'` or `'multiple'` string values.
  - Before: `grid.sortConfiguration = { multiple: true, triState: true }`
  - After: `grid.sortingOptions = { mode: 'multiple' }`

### Removed

- **BREAKING:** `triState` property has been removed from `GridLiteSortingOptions`. Tri-state sorting is now always enabled.

[0.12.0]: https://github.com/IgniteUI/igniteui-grid-lite/compare/0.11.0...0.12.0
[0.11.0]: https://github.com/IgniteUI/igniteui-grid-lite/compare/0.10.0...0.11.0
[0.10.0]: https://github.com/IgniteUI/igniteui-grid-lite/compare/0.9.0...0.10.0
[0.9.0]: https://github.com/IgniteUI/igniteui-grid-lite/compare/0.8.0...0.9.0
[0.8.0]: https://github.com/IgniteUI/igniteui-grid-lite/compare/0.7.1...0.8.0
[0.7.1]: https://github.com/IgniteUI/igniteui-grid-lite/compare/0.7.0...0.7.1
[0.7.0]: https://github.com/IgniteUI/igniteui-grid-lite/compare/0.6.0...0.7.0
[0.6.0]: https://github.com/IgniteUI/igniteui-grid-lite/compare/0.5.1...0.6.0
[0.5.0]: https://github.com/IgniteUI/igniteui-grid-lite/compare/0.4.0...0.5.0
[0.4.0]: https://github.com/IgniteUI/igniteui-grid-lite/compare/0.3.1...0.4.0
[0.3.1]: https://github.com/IgniteUI/igniteui-grid-lite/compare/0.3.0...0.3.1
[0.3.0]: https://github.com/IgniteUI/igniteui-grid-lite/compare/0.2.0...0.3.0
[0.2.0]: https://github.com/IgniteUI/igniteui-grid-lite/compare/0.1.0...0.2.0
[0.1.0]: https://github.com/IgniteUI/igniteui-grid-lite/releases/tag/0.1.0
