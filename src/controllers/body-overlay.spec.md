# BodyOverlayController

`BodyOverlayController` covers the body while loading, or shows why it has no rows: built-in content or the user's slotted content.

How it works:

1. **The grid calls `sync({ records, filters, load })` on every update, after the pipeline run:** the `data` watcher sets the shown view, and the run reports a remote hook.
   - `filters` produced the shown view, from the pipeline. Newer filters may still be running. The grid keeps them as state: a hook may return the same array, so only the filters change.
   - `load` comes from `LoadingController`. See `loading.spec.md`.
2. **It sets the overlay and the host custom states.**
3. **The grid renders `render(columns)` after the body.**

## Overlay

By priority:

| Load state | Records | Filters of the shown view | Overlay and state | Shown |
|---|---|---|---|---|
| `loading` | any | any | `loading` | a scrim over the rows: `loading` content, else a circular progress |
| `pending` | none | any | `loading` | the same: no rows to keep, so no message first |
| `idle`, `pending` | some | any | `none` | the rows |
| `idle` | none | none | `empty` | `empty` content, else "No records" |
| `idle` | none | some | `no-matches` | `no-matches` content, else `empty` content, else "No matching records" |

The scrim is `::part(loading)`. The message row is `::part(empty)` for both messages.

## Loading scrim

- It covers the body and takes its pointer input: clicks, mouse-wheel and touch scrolling do not reach rows about to change, and the scrollbar is covered. Headers and the filter row stay usable: a newer sort or filter run wins anyway.
- Keyboard navigation and scrolling keep working: a click on the scrim keeps focus in the body.

## Accessibility

- **Messages:** the grid may own rows only. The message is one row with one cell spanning every visible column. The cell holds a polite `role="status"` live region. It is rendered with its text, so whether a screen reader announces it is best effort, and no test covers the announcement. `ariaRows` adds the message row to the grid's `aria-rowcount`.
- **Loading:** the grid gets `aria-busy="true"`. The scrim is `aria-hidden`: it is not a row, and its progress bar would sit outside a cell. Costs: slotted `loading` text is silent to assistive technology, and most screen readers announce `aria-busy` weakly.

## Design decisions

| Chosen | Instead of | Because |
|---|---|---|
| One overlay, by priority | Loading and messages side by side | An initial load shows a progress, not "No records". |
| A scrim over the rows | Replace the rows | No layout jump or flash per remote sort. |
| Filters of the shown view | The requested filters | Clearing filters over a pending remote run showed "No records". |
| Slots | Template properties | Plain HTML, no re-render. The content needs no record context. |
| Nested slot fallback | Duplicate the `empty` content | Native: `<slot name="no-matches"><slot name="empty">`. |
| Row > cell > `status` | A bare `status` element | A grid owns rows only. axe cannot check it: it does not read `ElementInternals` roles. |
| Messages rendered only while empty | An always-present live region | An always-present row adds an empty row to the grid. Announcing a newly inserted region is best effort in some screen readers. |
| `slotchange` on the column slot only | On the render root | Message content in a named slot reset columns set by property. |

## Tests

`test/empty-state.test.ts`, `test/loading.test.ts`.
