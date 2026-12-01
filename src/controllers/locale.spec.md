# LocaleController

`LocaleController` gives the grid its locale: the grid's own `locale` when `Intl` accepts it, else the Ignite UI global locale from `igniteui-i18n-core`. The global one is the last `setCurrentI18n` or `<html lang>` change, `en-US` by default.

It wraps `igniteui-i18n-core`, so no other grid code imports it.

How it works:

1. **The grid writes `locale` when its own `locale` property changes.** An invalid tag warns once per assignment and is dropped.
2. **The grid reads `locale` in `willUpdate`.** A new value rebuilds the row renderer and the cell text. See `src/internal/format.spec.md`.
3. **A global change updates the grid.** The controller listens to the manager's `onResourceChange` while connected.
4. **Connecting updates the grid.** A global change made while detached fired no event here.

## Design decisions

| Chosen | Instead of | Because |
|---|---|---|
| Validate on assignment | Validate on every read | One warning per invalid tag, no dedupe state. |
| `locale` setter and getter | `resolve(own)` | The suite's internal `LocaleController` has the same API. |
| Own locale, else global | Also the nearest ancestor `lang`, as the suite controller does | The suite controller is not exported. Swapping it in later also adds `lang` inheritance: a grid in `<div lang="de-DE">` then formats in German. |
| No browser locale fallback | `navigator.language` | The suite's global locale always has a value. |

## Tests

`test/format.test.ts`, the `Grid` block.
