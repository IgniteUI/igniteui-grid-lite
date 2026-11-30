# HeaderStateProvider

`HeaderStateProvider` gives the column headers and the header row what they need from the grid, and nothing more: a small read-only **header state**, and the **actions** a header can take.

It owns one Lit context provider and renders nothing.

How it works:

1. **The grid calls `sync(values)` on every update.**
2. **If any value differs, it provides a new `HeaderState` object.** Every consumer re-renders.
3. **Otherwise the object stays,** and no consumer re-renders.

Before the first sync, consumers get `IDLE_HEADER`: no sort, the default sort mode, no resize, no open filter editor.

## Header state

| Field | Source | Used for |
|---|---|---|
| `sorting` | `model.query.sorting` | sort icon, `aria-sort`, position in the multi-sort order |
| `sortMode` | `grid.sortingOptions.mode` | the position badge, shown in `'multiple'` mode only |
| `resizing` | `ResizeController.indicatorActive` | the header's `resizing` part |
| `filterEditor` | `FilterController.editorColumn` | the header row's `filtered` part |
| `actions` | `headerActions(state)`, the same in every object | header clicks, resizing, moving the filter editor |

Values are compared by identity. `sorting` is the model's query part, which stays the same object until sorting changes. See `model.spec.md`.

Each action forwards to the matching `StateController` sub-controller. `sort` emits `sorting` and `sorted`.

During a resize drag only the width changes, so the header state stays: the resized header re-renders through its new column, and no other header does.

## Timing

- A column change reaches its header through the header row, one update after the grid's, the same way it reaches cells.
- The filter row calls `FilterController.editorChanged()` whenever its editor opens, closes or moves. That runs a grid update, which keeps `filterEditor` current. The body does not re-render: its inputs keep their identity.

## Not in the header state

- **The filter row.** It still consumes the whole `StateController` and re-renders on every model change, until the filter-editor session moves out of it.
- **Columns.** The header row gets them as a property.

## Design decisions

| Chosen | Instead of | Because |
|---|---|---|
| A narrow header state | The whole `StateController` | Consumers stop reaching into the model, the host and the controllers. A stub is enough to test a header. |
| New state only on change | Re-provide on every change | Re-providing re-rendered every header on each pointer move of a resize drag. |
| Synced by the grid in `update()` | Pushed by `StateController` | One sync per grid update. `update()` runs after `willUpdate`, where a data change can still change the query. |
| Actions in the header state | Events up to the grid | One seam. A header calls one method. |

## Tests

- `test/header-state.test.ts`: when new state is provided, through a stub host and consumer.
- `test/header.test.ts`: a header under a stub provider, without a grid.
- `test/resize.test.ts`, "A resize drag re-renders only the resized header": through the grid.
