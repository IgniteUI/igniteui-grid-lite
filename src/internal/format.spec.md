# Cell formatting

`createCellText(columns, locale)` returns the cell text function: `(field, record) => string`. The grid creates it with the row renderer. The row calls it per cell and passes the text to the cell as `formattedValue`.

```
grid.locale ──▶ LocaleController (own, else global) ─┐
                                                      ├──▶ createCellText ──▶ row._cellText ──▶ cell.formattedValue
grid columns (formatter, formatOptions, dataType) ────┘                                         ├─▶ <span part="text">
                                                                                                └─▶ cellTemplate ctx
```

## Order

| Configured | Text |
|---|---|
| `cellTemplate` | The template renders. It gets `value` (raw) and `formattedValue`. |
| `formatter` | `formatter(value, record)`, also for `null` and `undefined`. |
| `formatOptions` on a `number` column | `Intl.NumberFormat(locale, formatOptions)`. `null` and `undefined` show nothing. |
| Nothing | The value as text. `null` and `undefined` show nothing. |

`formatter` and `formatOptions` change the text only. Sorting and filtering use the raw value, so a `formatter` mapping `'US'` to `'United States'` is not found by the filter term `'United'`.

## Locale

From `LocaleController`. See `src/controllers/locale.spec.md`. A new locale or column change rebuilds the row renderer and the cell text, which re-renders every visible row.

## Invalid input

| Input | Result |
|---|---|
| `format-options` attribute is not a JSON object | Warns. Ignored. |
| `Intl` rejects `formatOptions`, e.g. `{ style: 'currency' }` without `currency` | Warns once per options object. The cells show the raw value. |
| `formatOptions` on a column other than `number` | Warns once per options object. Ignored. |
| `formatter` throws | The error propagates, as from `cellTemplate`. |

## Design decisions

| Chosen | Instead of | Because |
|---|---|---|
| Formatted in the row | Formatted in the cell | A `formatter` may read other record fields. A recycled cell with an equal `value` does not update. The row re-renders on every new record. |
| Cell text built with the row renderer | A cache per cell, or `igniteui-i18n-core`'s `NumberFormatter` | The renderer already rebuilds exactly on column or locale change. `NumberFormatter` merges default options (`maximumFractionDigits: 3`) and renders `null` as `'null'`. |
| `Intl.NumberFormatOptions` | The paid grid's `pipeArgs` | Standard and documented. `formatter` has the paid grid's signature and carries over unchanged. |
| Raw values for sorting and filtering | Formatted text | Predictable, matches the paid grid, and costs no formatter call per record per filter pass. |

## Tests

`test/format.test.ts`.
