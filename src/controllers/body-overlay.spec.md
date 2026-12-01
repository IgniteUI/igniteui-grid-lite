# BodyOverlayController

`BodyOverlayController` shows why the body has no rows: built-in text or the user's slotted content, over the body.

How it works:

1. **The grid calls `sync({ records, filters })` on every update.** `filters` produced the shown view, from the pipeline. Newer filters may still be running. The grid keeps them as state: a hook may return the same array, so only the filters change.
2. **It sets the overlay and the host custom states.**
3. **The grid renders `render(columns)` after the body.**

## Overlay

| Records | Filters of the shown view | Overlay and state | Shown |
|---|---|---|---|
| some | any | `none` | the rows |
| none | none | `empty` | `empty` content, else "No records" |
| none | some | `no-matches` | `no-matches` content, else `empty` content, else "No matching records" |

The message row is `::part(empty)` for both.

## Accessibility

The grid may own rows only. The message is one row with one cell spanning every visible column. The cell holds a polite `role="status"` live region. It is rendered with its text, so whether a screen reader announces it is best effort, and no test covers the announcement. `ariaRows` adds the message row to the grid's `aria-rowcount`.

## Design decisions

| Chosen | Instead of | Because |
|---|---|---|
| Filters of the shown view | The requested filters | Clearing filters over a pending remote run showed "No records". |
| Slots | Template properties | Plain HTML, no re-render. The content needs no record context. |
| Nested slot fallback | Duplicate the `empty` content | Native: `<slot name="no-matches"><slot name="empty">`. |
| Row > cell > `status` | A bare `status` element | A grid owns rows only. axe cannot check it: it does not read `ElementInternals` roles. |
| Rendered only while empty | An always-present live region | An always-present row adds an empty row to the grid. Announcing a newly inserted region is best effort in some screen readers. |
| `slotchange` on the column slot only | On the render root | Message content in a named slot reset columns set by property. |

## Loading

A loading overlay can reuse this controller and the body placement, not the message row: the row is counted in `aria-rowcount`, and a scrim over records would clash with data row 1.

## Tests

`test/empty-state.test.ts`.
