# HeaderStateProvider

`HeaderStateProvider` gives the column headers and the header row what they need from the grid, and nothing more: a small read-only **view** of the grid's state, and the **actions** a header can take.

It owns one Lit context provider and renders nothing.

How it works:

1. **The grid calls `sync(values)` on every update,** after `willUpdate`.
2. **If any value differs from the current view, it provides a new view object.** Every consumer re-renders.
3. **Otherwise the view stays,** and no consumer re-renders.

## The view

| Field | Source | Used for |
|---|---|---|
| `sorting` | `model.query.sorting` | sort icon, `aria-sort`, position in the multi-sort order |
| `sortMode` | `grid.sortingOptions.mode` | the position badge, shown in `'multiple'` mode only |
| `resizing` | `ResizeController.indicatorActive` | the header's `resizing` part |
| `filtering` | the column whose filter editor is open | the header row's `filtered` part |
| `actions` | set once | header clicks, resizing, moving the filter editor |

Values are compared by identity. `sorting` is the model's query part, which stays the same object until sorting changes. See `model.spec.md`.

## Actions

| Action | Forwards to |
|---|---|
| `sort(column)` | `SortController.sortFromHeaderClick`: emits `sorting` and `sorted` |
| `editFilter(column)` | `FilterController.setActiveColumn` |
| `resizeStart`, `resize`, `resizeStop`, `autosize` | `ResizeController` |

The actions object is the same across views, so a consumer can keep a reference.

## What re-renders

| Change | Consumers re-rendered through the view |
|---|---|
| A sort, the sort mode, resize start or stop, the filter editor opening, closing or moving | all |
| A column width, during a resize drag | none. The resized header re-renders through its new column. |
| Any other grid update | none |

## Not in the view

- **The filter row.** It still consumes the whole `StateController` and re-renders on every model change, until the filter-editor session moves out of it.
- **Columns.** The header row gets them as a property.

## Design decisions

| Chosen | Instead of | Because |
|---|---|---|
| A narrow view | The whole `StateController` | Consumers stop reaching into the model, the host and the controllers. A stub view is enough to test a header. |
| A new view only on change | Re-provide on every change | Re-providing re-rendered every header on each pointer move of a resize drag. |
| Synced by the grid in `update()` | Pushed by `StateController` | One sync per grid update. `update()` runs after `willUpdate`, where a data change can still change the query. |
| Actions in the view | Events up to the grid | One seam. A header calls one method. |

## Tests

- `test/header-state.test.ts`: when a new view is provided, through a stub host and consumer.
- `test/header.test.ts`: a header under a stub provider, without a grid.
- `test/resize.test.ts`, "A resize drag re-renders only the resized header": through the grid.
