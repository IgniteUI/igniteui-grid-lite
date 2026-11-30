# ActiveCell

`ActiveCell` holds the grid's **active cell**: the cell keys move from, which shows as active and takes focus.

It touches no element. It reads columns from `GridModel` and the row count from the grid, and does its DOM work through `GridDOMController`.

```mermaid
flowchart LR
  grid["Grid<br/>click, keydown, navigateTo"] -->|plain values| cell[ActiveCell]
  cell -->|nextCell| rules["Movement rules<br/>pure"]
  cell -->|scroll, focus, row marks| dom[GridDOMController]
  dom --> rows["Rendered rows"]
  renderer["Row renderer"] -->|columnAt| cell
```

How it works:

1. **The grid turns events into plain values.** A click becomes a cell, a keydown a key name. Keys from templated content stay there.
2. **`ActiveCell` sets the node and marks the rendered rows** it leaves and enters. Rows rendered later read `columnAt` through the renderer.
3. **Keys and `navigateTo` reveal the cell**: scroll to the row, wait until it is rendered, then scroll to the cell. Keys also focus it. A newer reveal or click cancels the rest.
4. **A click focuses the cell under the pointer.**

## Movement rules

`nextCell(from, key, area)` is pure. `area` holds the visible column keys and the row count.

- **ArrowUp, ArrowDown, Home, End**: change the row.
- **ArrowLeft, ArrowRight**: change the column.
- **Every key clamps** to the visible columns and the rows. A row past the end comes back in range.
- **A hidden or missing column** lands on the first visible one, for every key.
- **Nothing active**: keys act from row 0, first visible column. ArrowDown lands on row 1.
- **Other keys, or no visible columns or rows**: no move. The grid doesn't prevent the key's default.

## Actions

- `click(node)`: activates and focuses the cell. Focusable templated content keeps the focus.
- `press(key)`: moves by the rules, then reveals and focuses. Returns whether the grid handles the key, also at a boundary.
- `navigateTo(row, { column, activate })`: reveals without focus. Without a column, only the row. Activation without a column keeps the active one while visible, else the first visible.
- `columnAt(row)`: the active column on that row. Undefined on every other row.

## Design decisions

- **Movement rules are a pure function, not a port.** The DOM side has one real adapter. Each rule is a unit test without a grid.
- **Rows get the column, not the node.** Only the active row receives one.
- **One reveal path for every move.** Keys differ only in the target. A row or column scrolled out of view comes back on any key.
- **Two routes into rows, one rule.** A grid update doesn't make the virtualizer re-render its rows, so `markActive` writes to the rendered rows it leaves and enters. The renderer covers rows rendered later. Both take `columnAt`. The renderer binds with `live`: a recycled row must not keep a value `markActive` wrote.
- **The newest reveal wins.** Each reveal and click bumps a counter, and a pending reveal stops once it changed. A `navigateTo` without activation also cancels a pending key move.
- **No grid update on activation.** Nothing in the grid's own render reads the active cell.
- **No reset on disconnect.** A grid moved in the page keeps its active cell, as it keeps its sort and filters.

## Tests

- `test/active-cell.test.ts`: the movement rules.
- `test/navigation.test.ts`, `test/activation.test.ts`, `test/roving-focus.test.ts`: through the grid.
