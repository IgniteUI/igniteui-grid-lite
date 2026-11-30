import type { ActiveNode, GridHost, Keys, NavigateToOptions } from '../internal/types.js';
import { clamp, visibleColumns } from '../internal/utils.js';
import { activeColumnAt, type GridDOMController } from './dom.js';
import type { GridModel } from './model.js';

/** What a reveal does once the row is rendered. */
type Reveal = 'scroll' | 'focus';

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

/** The grid's active cell: clicks, keys and `navigateTo` in, scroll, focus and row marks out. */
export class ActiveCell<T extends object> {
  readonly #host: Pick<GridHost<T>, 'totalItems'>;
  readonly #model: GridModel<T>;
  readonly #dom: GridDOMController<T>;

  /** Undefined until a click, a key or `navigateTo` activates a cell. */
  #node?: ActiveNode<T>;

  constructor(
    host: Pick<GridHost<T>, 'totalItems'>,
    model: GridModel<T>,
    dom: GridDOMController<T>
  ) {
    this.#host = host;
    this.#model = model;
    this.#dom = dom;
  }

  /** The active column on `row`. Undefined on every other row. */
  public columnAt(row: number): Keys<T> | undefined {
    return activeColumnAt(this.#node, row);
  }

  public click(node: ActiveNode<T>): void {
    this.#set(node);
    this.#dom.focusCell(node);
  }

  /** @returns Whether `key` moved the active cell. The caller then prevents its default. */
  public press(key: string): boolean {
    const node = nextCell(this.#node, key, this.#area);

    if (!node) {
      return false;
    }

    this.#set(node);
    this.#reveal(node.row, node.column, 'focus');

    return true;
  }

  /** Scrolls without focus. Activation without a column keeps the active one, else the first. */
  public async navigateTo(row: number, options?: NavigateToOptions<T>): Promise<void> {
    const { column, activate } = options ?? {};
    const target = column ?? this.#node?.column ?? this.#area.columns[0];

    if (activate && target !== undefined) {
      this.#set({ row, column: target });
    }

    await this.#reveal(row, column, 'scroll');
  }

  get #area(): CellArea<T> {
    const columns = visibleColumns(this.#model.columns).map((column) => column.field);
    return { columns, rows: this.#host.totalItems };
  }

  #set(node: ActiveNode<T>): void {
    const previous = this.#node;

    this.#node = node;
    this.#dom.markActive(previous, node);
  }

  /** Scrolls to the row, then, once it is rendered, to the cell. Without a column, only the row. */
  async #reveal(row: number, column: Keys<T> | undefined, mode: Reveal): Promise<void> {
    const active = this.#node;

    await this.#dom.scrollToRow(row);
    await this.#dom.whenRendered(row);

    // A newer activation replaced this one during the waits.
    if (active !== this.#node || column === undefined) {
      return;
    }

    this.#dom.scrollToCell({ row, column });

    if (mode === 'focus') {
      this.#dom.focusCell({ row, column });
    }
  }
}
