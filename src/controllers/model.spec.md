# GridModel

`GridModel` holds the grid's columns and the user's sorting and filter expressions. From these two inputs it derives the **query**: the expressions completed with their column's options, ready for the data pipeline.

It has no DOM, no events and no rendering. Every rule below can be tested without a grid.

```mermaid
flowchart TD
  writers["Grid setters, grid.sort(), grid.filter(),<br/>column elements, resize, header, filter row"]

  subgraph model [GridModel]
    columns[Columns]
    expressions[Expressions, as given]
    derive[Derive the query]
    query[Query]
    columns --> derive
    expressions --> derive
    derive --> query
  end

  writers -->|write| columns
  writers -->|write| expressions
  derive -->|"onChange('query' or 'render')"| grid["Grid<br/>'query': run the pipeline, then render<br/>'render': render only"]
  query -->|read| readers[Data pipeline, headers, filter row]
```

How it works:

1. **Every write stores its input.** Columns get their defaults applied. Expressions are copied and frozen exactly as given.
2. **After every write, the model rebuilds the query from scratch.** For each expression it finds the column, fills in the options the expression omits, and turns condition names into operations. A filter expression that can't become an operation is left out.
3. **It compares the new query with the previous one, field by field.**
   - If they differ, the new query replaces the old one and the listener gets `'query'`.
   - Otherwise the old query object stays and the listener gets `'render'`.

`StateController` creates the model, exposes it as `state.model`, and turns each change into a grid update.

## Concepts

- **Column**: the configuration that presents one record field. It covers data type, header, width, visibility, and sort and filter options.
- **Sorting expression**: orders records by one column's values in a direction.
- **Filter expression**: a condition on one column's values that a record must meet to stay in view.
- **Resolution**: completing an expression with its column's options, for example filling in the column's comparer, or turning the condition name `'contains'` into the string `contains` operation.
- **Query**: the resolved sorting and filter expressions currently shaping the view.
- **Unresolved filter expression**: a filter expression that cannot run yet. See [Unresolved filter expressions](#unresolved-filter-expressions).

## Expressions are stored as given

The model keeps a copy of each expression exactly as the caller wrote it. It never mutates the caller's object, and its own copies are frozen. Everything the model hands back is a fresh copy.

So these round-trip unchanged:

```ts
grid.filterExpressions = [{ key: 'name', condition: 'contains', searchTerm: 'a' }];
grid.filterExpressions; // [{ key: 'name', condition: 'contains', searchTerm: 'a' }]
```

Resolved values never leak into what the caller reads back. The grid's `sorting`, `filtering` and `filtered` event payloads follow the same rule. Filter expressions read back grouped by column, in the order the columns were first filtered.

The filter row writes the same shape as the API: it stores conditions by name and leaves `caseSensitive` and `criteria` out, so its filters follow the column like any other.

## Resolution

The query is recomputed on every write, to the columns or to the expressions.

**Sorting expressions:**

| Option | Value |
|---|---|
| `caseSensitive` | expression → column `sortingCaseSensitive` → `false` |
| `comparer` | expression → column `sortConfiguration.comparer` → none |

**Filter expressions:**

| Option | Value |
|---|---|
| `condition` | an operation is used as is. A name is looked up among the operations the column's data type offers. |
| `caseSensitive` | expression → column `filteringCaseSensitive` → `false` |
| `criteria` | expression → `'and'` |

An option set on the expression always wins. An omitted option follows the column, and keeps following it:

```ts
grid.columns = [{ field: 'name', sortingCaseSensitive: true }];
grid.sort({ key: 'name', direction: 'ascending' }); // case sensitive

grid.columns = [{ field: 'name', sortingCaseSensitive: false }];
// The same sort is now case insensitive. Nothing was re-applied.
```

**Timing does not matter.** Expressions set before or after their columns, and before or after the grid's first render, give the same query.

## Unresolved filter expressions

A filter expression is unresolved when its condition is a name and the model cannot turn it into an operation:

| Situation | Example | Warning |
|---|---|---|
| The column does not exist yet | `{ key: 'name', condition: 'contains' }` before `name` is configured | none. Waiting is normal. |
| The column's data type lacks the name | `{ key: 'id', condition: 'contains' }` on a `number` column | `console.warn`, once per stored expression |

An unresolved expression:
- is kept and read back by `filterExpressions`
- has no effect on the view
- is not shown in the filter row, though its Reset removes it with the column's other filters
- resolves by itself when the column arrives, or when its data type changes to one that offers the name

Only an own property of the operand set counts as a condition. `'toString'` is never one.

Sorting expressions are never unresolved. A sort reads values straight from the records, so without a column it applies with default options. That keeps sorting by a field that isn't shown working.

## Writes

| Member | Effect |
|---|---|
| `setColumns(configs)` | Replaces all columns and applies defaults. |
| `patchColumns(patches)` | Merges each patch into the column with the same `field`. Only options present on the patch change. Unknown fields are ignored. |
| `sort(exprs, 'replace')` | Replaces all sorting. |
| `sort(exprs, 'merge')` | Merges each expression into the stored one for its column, or adds it at the end. |
| `filter(exprs, 'replace')` | Replaces all filters. Returns the new entries. |
| `filter(exprs, 'append')` | Adds the expressions after the column's existing ones. Returns the new entries. |
| `clear('sort' \| 'filter', key?)` | Removes one column's expressions, or all. |
| `modify(entry, expr)` | Replaces one stored filter expression. Its column stays the same. |
| `remove(entry)` | Removes one stored filter expression. |

`direction: 'none'` removes the column's sort, in both modes.

The column array is replaced on every change, so consumers can detect changes by identity.

## Reads

| Member | Returns |
|---|---|
| `columns` | The columns, defaults applied. |
| `sorting` | Sorting expressions as given, in order. |
| `filtering` | Filter expressions as given, grouped by column, unresolved included. |
| `query` | The resolved query. The same object until it changes, and so is each of its `sorting` and `filtering` parts. A column's position in `query.sorting` is its sort order. |
| `entries(key)` | The column's filter expressions as entries, unresolved included. |
| `has(entry)` | Whether the entry is still stored. |

## Filter entries

A column can hold several filter expressions. The filter row needs to point at one of them to edit, remove or select it. `entries(key)` and `filter()` return one entry per stored expression:

```ts
const [entry] = model.entries('name');
entry.expression; // as given, frozen
entry.resolved;   // as resolved now, undefined while unresolved

model.modify(entry, { ...entry.expression, searchTerm: 'b' });
model.remove(entry);
```

An entry is stable: the same object across every write until it is removed. An entry that is no longer stored is ignored by `modify` and `remove`.

The filter row edits a draft linked to its entry. The draft holds the operation; committing stores a copy with the condition's name, and the draft then follows the stored entry. The filter row shows only resolved entries.

## Change notification

Every write calls the listener once, with one of the kinds below. A write the model ignores, such as `modify` or `remove` on a stale entry, calls nothing.

- `'query'`: the resolved query differs from before. The grid runs the data pipeline, then renders.
- `'render'`: the query is unchanged. The grid renders only.

| Write | Kind |
|---|---|
| Add a sort, change a filter's search term | `'query'` |
| Change a column's case sensitivity while it is sorted or filtered | `'query'` |
| Configure the column an unresolved filter was waiting for | `'query'` |
| Change width, visibility, header or templates | `'render'` |
| Change a column's case sensitivity while it is neither sorted nor filtered | `'render'` |
| Set exactly the same expressions again | `'render'` |

A column or expression write therefore re-runs remote data hooks only when the query really changed. Assigning `data` always runs the pipeline, before the first render too, and shares the run with a query change in the same update.

The grid resets the scroll position whenever `query.filtering` changes, and only then.

## Not in the model

These stay in `SortController`, `FilterController` and the grid:
- The cancelable `sorting` and `filtering` events, and `sorted` and `filtered`.
- UI rules: the header click direction cycle, single or multiple sort mode, the filter row's default expression.
- Pipeline scheduling and rendering.

## Design decisions

| Chosen | Instead of | Because |
|---|---|---|
| Store expressions as given, derive the query | Store resolved expressions | Resolved copies go stale when columns change. Re-resolving them would need markers for which options the user set, which is the input itself. |
| Keep expressions for unknown columns | Drop them | Columns often arrive after the expressions: slotted late, or set after `filterExpressions`. |
| Sort without a column using defaults | Ignore sorts without a column | Sorting by a field that isn't a column must keep working. |
| Keep an unknown condition name without effect, and warn | Throw | A column change can make a name invalid. There is no caller there to throw to, and one rule covers both paths. |
| Read back as given | Read back resolved | One shape for every expression. State can be saved and restored, because string conditions stay serializable. |
| Entries as handles | A public `id`, or an index | An `id` adds public surface. An index breaks when an event listener changes state mid-action. |
| One listener with a change kind | Each write returns what to do | Callers would again each have to remember the consequences. |
| No events or UI rules | The model emits events | Keeps the model free of the DOM and testable on its own. |

## Known limitations

- Column patches match by `field`. Changing `field` on a column element doesn't reach the model; if the new field names another column, that column takes the element's options.
- Remote data hooks read `filterExpressions`, which includes unresolved expressions, but adding or removing one does not run them. A remote filter on a field that is not a column never runs.

## Tests

- `test/model.test.ts`: the rules above, through the model's interface. No DOM.
- `test/grid.properties.test.ts`, "expressions resolve against columns": the same rules through the grid's public interface, including when remote data hooks run.
- `test/data-operation/filter-ui.test.ts`, "Stored expressions": the filter row's side of the rules.
