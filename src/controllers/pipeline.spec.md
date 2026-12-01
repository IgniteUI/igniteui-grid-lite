# DataPipeline

`DataPipeline` turns the grid's data and query into the **view**: the records the grid shows, filtered and sorted. Remote data hooks can replace either step.

It has no DOM and no rendering. Every rule below can be tested without a grid.

```mermaid
flowchart LR
  input["data + query"] --> filter["Filter<br/>filter hook, or built-in"]
  filter --> sort["Sort<br/>sort hook, or built-in"]
  sort --> view["onView(view, query)"]
```

How it works:

1. **The grid calls `run(data, query)` on every update.** The pipeline starts a run only when `data` or `query` is a different object than in the last run.
2. **A run filters, then sorts,** on a copy of the data. A configured hook replaces its built-in step.
3. **The latest run wins.** When a run finishes after a newer one started, its view is dropped.
4. **`settled`** resolves once the latest run has handed over its view, or failed.

`onView` also gets the query the view came from. Newer queries may still be running.

## Concepts

- **Data**: the records the user assigned to `grid.data`.
- **Query**: the resolved sorting and filter expressions. See `model.spec.md`.
- **View**: the data after filtering and sorting. The grid shows it and returns it from `dataView`.
- **Hook**: a user function from `dataPipelineConfiguration` that replaces the filter or sort step, usually to call a server.
- **Run**: one pass from data and query to view.

## When a run starts

`run` compares its inputs by identity:

| Input | Runs |
|---|---|
| A new `data` array | yes |
| `data` changed in place, then `grid.requestUpdate('data')` | yes |
| A new query object | yes |
| The same `data` and query objects | no |
| New hooks on `dataPipelineConfiguration` | no, until the next data or query change |

The grid passes a copy of `data`, taken on each data change, so an in-place change gets a new array too. The model replaces the query object only when the query changes (see `model.spec.md`). So identity is enough. Lit batches property changes into one update, so `grid.data = d; grid.sort(x)` in one task shares one run.

The grid calls `run` in `update`, after `willUpdate`. Assigning `data` can generate columns there, which can change the query.

## Hooks

```ts
grid.dataPipelineConfiguration = {
  // `fetchRecords` stands for your server call.
  filter: ({ grid }) => fetchRecords(grid.filterExpressions),
};
```

- A hook replaces its built-in step only. With only a `sort` hook, the built-in filter still runs, and the hook receives the filtered records.
- A hook gets a copy of the data. Changing it in place does not touch `grid.data`.
- A hook may return the records, or a Promise of them.
- The pipeline reads the hooks at the start of each run.

## Latest run wins

Runs overlap when a hook is slow. Each run's view is handed over only while the run is still the latest:

```text
run A starts ──────────────────────── A resolves → dropped
       run B starts ──── B resolves → view
```

A run is never cancelled: its hook still finishes.

## Settled

A run started while waiting on `settled` extends the wait.

The grid adds rendering on top, in `_pipelineComplete`:

```text
updateComplete → settled → updateComplete
```

`sorted` and `filtered` await `_pipelineComplete`, so they fire after the view they describe has rendered. Two quick sorts both report the second result.

## Failures

A hook that rejects or throws fails the run:
- the previous view stays
- the error goes to `console.error`
- `settled` resolves

## Activity

`onActivity` gets `busy` when a run with hooks starts, and `idle` when the latest run settles or a run without hooks starts. Changes only. `idle` comes before the view, so the host updates once. See `loading.spec.md`.

## In the grid

Assigning `data` shows the new records unprocessed right away. The run replaces them with the view.

## Design decisions

| Chosen | Instead of | Because |
|---|---|---|
| Run on every update, skip on the same inputs | Explicit run requests | One trigger point. Nothing to remember at each write, and no reliance on method names or decorator order. |
| Compare inputs by identity | Compare contents | The model already keeps the query object until it changes. Contents would cost a deep comparison per update. |
| Latest wins by task identity | Cancel older runs | Hooks get no cancellation signal, so they can't stop anyway. |
| `settled` waits through newer runs | Resolve on the awaited run | A dropped run hands over nothing. Events would fire with a stale view. |
| Keep the previous view on failure, and log | Clear the view, or swallow the error | A failed remote call should not blank the grid. Hooks are user code: a swallowed error hides bugs. |
| Always asynchronous | Synchronous without hooks | One path. See Known limitations. |

## Known limitations

- Every run is asynchronous, even without hooks. A sort or filter costs two grid updates: one for the headers, one for the view.

## Tests

- `test/pipeline.test.ts`: the rules above, through the pipeline's interface. No DOM.
- `test/grid.properties.test.ts`, "expressions resolve against columns": when remote data hooks run, and data changed in place, through the grid.
- `test/data-operation/sort-ui.test.ts` and `filter-ui.test.ts`, "Events": `sorted` and `filtered` fire after the latest view renders.
