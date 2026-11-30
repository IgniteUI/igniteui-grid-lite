import type { ActiveNode, Keys } from '../internal/types.js';
import { clamp } from '../internal/utils.js';

/** What the movement rules see of the grid. */
export interface CellArea<T> {
  /** Visible column keys, in order. */
  readonly columns: readonly Keys<T>[];
  readonly rows: number;
}

type Move = <T>(from: ActiveNode<T>, area: CellArea<T>) => ActiveNode<T>;

/** A hidden or missing column lands on the first. */
function toRow<T>(from: ActiveNode<T>, row: number, area: CellArea<T>): ActiveNode<T> {
  const { columns } = area;
  const column = columns.includes(from.column) ? from.column : columns[0];

  return { column, row: clamp(row, 0, area.rows - 1) };
}

/** Clamps at the visible ends. A hidden or missing column lands on the first. */
function toColumn<T>(from: ActiveNode<T>, offset: -1 | 1, area: CellArea<T>): ActiveNode<T> {
  const { columns } = area;
  const index = clamp(columns.indexOf(from.column) + offset, 0, columns.length - 1);

  return { ...from, column: columns[index] };
}

const MOVES = new Map<string, Move>([
  ['ArrowDown', (from, area) => toRow(from, from.row + 1, area)],
  ['ArrowUp', (from, area) => toRow(from, from.row - 1, area)],
  ['Home', (from, area) => toRow(from, 0, area)],
  ['End', (from, area) => toRow(from, area.rows - 1, area)],
  ['ArrowLeft', (from, area) => toColumn(from, -1, area)],
  ['ArrowRight', (from, area) => toColumn(from, 1, area)],
]);

/**
 * The cell `key` moves to. Without `from`, keys act from row 0, first column:
 * ArrowDown lands on row 1.
 *
 * @returns `undefined` for a key that doesn't move, or a grid without visible columns or rows.
 */
export function nextCell<T>(
  from: ActiveNode<T> | undefined,
  key: string,
  area: CellArea<T>
): ActiveNode<T> | undefined {
  const move = MOVES.get(key);
  const [first] = area.columns;

  if (!move || first === undefined || area.rows === 0) {
    return undefined;
  }

  return move(from ?? { column: first, row: 0 }, area);
}
