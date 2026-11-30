# FilterEditor

`FilterEditor` holds the filter row's editing **session**: which column's editor is open, the **draft** the user is editing, the input's **text**, and the stored **entry** the draft edits.

It has no DOM and renders nothing. The filter row renders its `state` and calls its actions.

```mermaid
flowchart LR
  row["Filter row"] -->|actions| editor[FilterEditor]
  header["Header row"] -->|move| editor
  editor -->|writes| writer["FilterController<br/>filtering, filtered events"]
  writer --> model[GridModel]
  model -->|columns, entries| editor
  editor -->|state| row
```

How it works:

1. **Each action changes the session, writes a filter, or both.** Writes go through a `FilterWriter`. In the grid that is `FilterController`, so each write fires `filtering` and `filtered`.
2. **A session change calls `onChange`.** The grid re-renders.
3. **`state` is a new object only when the session, the columns, the filters or their entries changed.** Otherwise the filter row does not re-render. It is frozen, down to its session, draft and entry lists.

## Session

- **Column**: the open column, at its current configuration. Once it is hidden, removed or made non-filterable, the next read ends the session. The grid reads on the update the column change causes. The session does not come back with the column.
- **Draft**: the expression being edited, without its term. Its condition is an operation. A commit stores the condition by name.
- **Text**: what the input shows. A commit parses the term from it: number columns with `parseFloat`. Empty, or not a number, is no term.
- **Entry**: the stored entry the draft edits. Without one, or once it is removed, the next commit adds.

## Actions

- `open(key, entry?)`: opens on a filterable column, with a new draft on its first condition, or on `entry`.
- `move(key)`: a header click. Moves an open editor to a filterable column, with a new draft.
- `close()`
- `edit(entry)`: the draft takes the entry's values.
- `input(text)`: a term commits. No term removes the edited entry. The text stays either way.
- `condition(name)`: commits when the text holds a term or the condition is unary. Otherwise only the draft changes.
- `next()`: Enter. A new draft on the same column. The committed filter stays.
- `toggleCriteria(entry)`: flips `and` and `or`. An edited entry keeps its draft in step.
- `remove(entry)`: removing the edited entry starts a new draft.
- `removeAll()`: clears the open column's filters.

## Commit rules

- A commit modifies the edited entry, or adds. `filtering` reports the same type.
- After a commit, the draft follows the stored entry, and the text stays as typed. An unresolved entry keeps the draft's own values.
- A canceled `filtering` leaves the filters as they were. The session keeps the edit, so the next commit includes it.

## State

- `columns`: the model's columns.
- `entries`: the resolved entries per column, in the order given. Unresolved entries are not shown.
- `open`: the session, with `entry` only while stored. Undefined while closed.
- `actions`: the editor itself, the same in every state.

`column` gives the open column's key without building the state. The grid passes it to the header row.

## Design decisions

- **Its own module, not `GridModel`.** The model has no events, and every commit must fire the cancelable `filtering` first.
- **Not `FilterController`.** Tests need no grid host: a stand-in writer over a real `GridModel` is enough.
- **The session ends when it is read, not through a hook.** The column change already re-renders the grid, which reads the editor. Nothing else has to call it.
- **The state compares entries by identity too.** Setting equal filters again keeps the model's query object but replaces every entry. Chips must point at the stored ones.
- **The session holds the text, not the parsed term.** The input never loses a partial number such as `-`, and a commit without a term stores none.

## Tests

- `test/filter-editor.test.ts`: the session rules, with a stand-in writer over a real `GridModel`.
- `test/data-operation/filter-ui.test.ts`: through the grid.
