# LoadingController

`LoadingController` gives the load state: the grid's own `loading`, or a remote hook run.

1. **The grid writes `loading` from its property on every update.** It shows at once.
2. **The pipeline's activity arrives through `activity`.** `busy` turns the remote state `pending`, and `loading` after `REMOTE_LOADING_DELAY` (300 ms). `idle` cancels the timer and turns it `idle`. Each change updates the grid.
3. **The grid reads `state`:** `loading` when its own `loading` is set, else the remote state.

The overlay shows `pending` at once when no rows show, so an initial remote load shows no message first. With rows, it waits for `loading`. See `body-overlay.spec.md`.

## Design decisions

| Chosen | Instead of | Because |
|---|---|---|
| Delay for remote runs only | Delay `loading` too | The user controls `loading`. Hooks often answer in milliseconds. |
| No delay over no rows | Always delay | A message would show first, and be announced, then the scrim. |
| `grid.loading` reads back what was set | Merge in remote runs | What would `grid.loading = false` mean mid-run? `:state(loading)` shows the merged state. |
| The timer runs on while detached | Cancel on disconnect | Lit updates a detached host. Nothing to restore on reconnect. |
| Its own controller | The pipeline or the overlay | The pipeline has no UI policy. The overlay maps state to content. |

## Tests

`test/loading.test.ts`, "Remote hooks".
