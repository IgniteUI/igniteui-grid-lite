import type { ActiveNode, GridHost, Keys, NavigateToOptions } from '../internal/types.js';
import { clamp, visibleColumns } from '../internal/utils.js';
import type { GridDOMController } from './dom.js';
import type { GridModel } from './model.js';

type Reveal = 'scroll' | 'focus';
type Step = -1 | 0 | 1;

/** The grid's view: its row count. */
type RowSource<T extends object> = Pick<GridHost<T>, 'totalItems'>;

/** A row, and a column when given. */
type Target<T> = { readonly row: number; readonly column?: Keys<T> };

/** What the movement rules see of the grid. */
export interface CellArea<T> {
  /** Visible column keys, in order. */
  readonly columns: readonly Keys<T>[];
  readonly rows: number;
}

/** A key's move: the next row from the current one, and a column step. */
interface Move {
  row(row: number, rows: number): number;
  readonly step: Step;
}

/** Keyed by `KeyboardEvent.key`. */
const MOVES = {
  ArrowDown: { row: (row) => row + 1, step: 0 },
  ArrowUp: { row: (row) => row - 1, step: 0 },
  Home: { row: () => 0, step: 0 },
  End: { row: (_, rows) => rows - 1, step: 0 },
  ArrowLeft: { row: (row) => row, step: -1 },
  ArrowRight: { row: (row) => row, step: 1 },
} satisfies Record<string, Move>;

type NavKey = keyof typeof MOVES;

function isNavKey(key: string): key is NavKey {
  return Object.hasOwn(MOVES, key);
}

/** `step` columns from `column`, clamped. A hidden or missing column (index -1) lands on the first. */
function columnFrom<T>(
  columns: readonly Keys<T>[],
  column: Keys<T> | undefined,
  step: Step
): Keys<T> | undefined {
  const index = column === undefined ? -1 : columns.indexOf(column);
  return columns[clamp(index + step, 0, columns.length - 1)];
}

/**
 * The cell `key` moves to, clamped to the area. Without `from`, keys act from row 0, first column.
 *
 * @returns `undefined` for a key that doesn't move, or a grid without visible columns or rows.
 */
export function nextCell<T>(
  from: ActiveNode<T> | undefined,
  key: string,
  area: CellArea<T>
): ActiveNode<T> | undefined {
  if (!isNavKey(key) || area.rows === 0) {
    return undefined;
  }

  const { row, step } = MOVES[key];
  const start = from ?? { column: area.columns[0], row: 0 };
  const column = columnFrom(area.columns, start.column, step);

  if (column === undefined) {
    return undefined;
  }

  return { column, row: clamp(row(start.row, area.rows), 0, area.rows - 1) };
}

/** The grid's active cell. */
export class ActiveCell<T extends object> {
  readonly #host: RowSource<T>;
  readonly #model: GridModel<T>;
  readonly #dom: GridDOMController<T>;

  /** Undefined until activation. */
  #node?: ActiveNode<T>;

  /** Bumped by each reveal and click. A pending reveal stops once it changed. */
  #reveals = 0;

  constructor(host: RowSource<T>, model: GridModel<T>, dom: GridDOMController<T>) {
    this.#host = host;
    this.#model = model;
    this.#dom = dom;
  }

  /** Undefined on every row but the active one. */
  public columnAt(row: number): Keys<T> | undefined {
    return this.#node?.row === row ? this.#node.column : undefined;
  }

  public click(node: ActiveNode<T>): void {
    this.#reveals++;
    this.#set(node);
    this.#dom.focusCell(node);
  }

  /** @returns Whether the grid handles `key`, also when it can't move further. */
  public press(key: string): boolean {
    const node = nextCell(this.#node, key, this.#area);

    if (!node) {
      return false;
    }

    this.#set(node);
    this.#reveal(node, 'focus');

    return true;
  }

  /** Scrolls without focus. */
  public async navigateTo(row: number, options?: NavigateToOptions<T>): Promise<void> {
    const { column, activate } = options ?? {};
    const target = { row, column };

    if (activate) {
      this.#activate(target);
    }

    await this.#reveal(target, 'scroll');
  }

  get #area(): CellArea<T> {
    const columns = visibleColumns(this.#model.columns).map((column) => column.field);
    return { columns, rows: this.#host.totalItems };
  }

  /** Without a column, keeps the active one while visible, else the first visible. */
  #activate({ row, column }: Target<T>): void {
    const target = column ?? columnFrom(this.#area.columns, this.#node?.column, 0);

    if (target !== undefined) {
      this.#set({ row, column: target });
    }
  }

  #set(node: ActiveNode<T>): void {
    const previous = this.#node;
    this.#node = node;

    for (const row of previous ? [previous.row, node.row] : [node.row]) {
      this.#dom.markActive(row, this.columnAt(row));
    }
  }

  /** Scrolls to the row, then, once it is rendered, to the cell. */
  async #reveal({ row, column }: Target<T>, mode: Reveal): Promise<void> {
    const reveal = ++this.#reveals;

    await this.#dom.scrollToRow(row);

    if (column === undefined) {
      return;
    }

    await this.#dom.whenRendered(row);

    if (reveal !== this.#reveals) {
      return;
    }

    const cell = { row, column };
    this.#dom.scrollToCell(cell);

    if (mode === 'focus') {
      this.#dom.focusCell(cell);
    }
  }
}
