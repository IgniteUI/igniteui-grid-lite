import type { ReactiveController } from 'lit';
import { NO_SCROLL, SENTINEL_NODE } from '../internal/constants.js';
import type { ActiveNode, NavigateToOptions } from '../internal/types.js';
import { visibleColumns } from '../internal/utils.js';
import { nextCell } from './active-cell.js';
import type { GridDOMController } from './dom.js';
import type { StateController } from './state.js';

/** Minimal scroll that shows the target. */
const SCROLL_NEAREST: ScrollIntoViewOptions = { block: 'nearest' };

/** The active node a row at `index` receives: only the active row sees it. */
export function activeNodeFor<T extends object>(active: ActiveNode<T>, index: number) {
  return active.row === index ? active : (SENTINEL_NODE as ActiveNode<T>);
}

/** Keys that scroll the cell, not the row. */
const COLUMN_KEYS = new Set(['ArrowLeft', 'ArrowRight']);

export class NavigationController<T extends object> implements ReactiveController {
  protected get _virtualizer() {
    return this._dom.virtualizer;
  }

  protected _active = SENTINEL_NODE as ActiveNode<T>;

  protected get nextNode() {
    return this._active === SENTINEL_NODE
      ? ({ column: this._firstColumn, row: 0 } as ActiveNode<T>)
      : ({ ...this._active } as ActiveNode<T>);
  }

  protected get _columns() {
    return visibleColumns(this._state.columns);
  }

  protected get _firstColumn() {
    return this._columns.at(0)?.field ?? SENTINEL_NODE.column;
  }

  protected queryRowByIndex(index: number) {
    return this._dom.rows.find((row) => row.index === index);
  }

  /** The rendered cell at `node`, if its row and column are in the DOM. */
  #queryCell(node: ActiveNode<T>) {
    return this.queryRowByIndex(node.row)?.cells.find((cell) => cell.column.field === node.column);
  }

  protected scrollToCell(node: ActiveNode<T>) {
    this.#queryCell(node)?.scrollIntoView(SCROLL_NEAREST);
  }

  public get active(): ActiveNode<T> {
    return this._active;
  }

  public set active(node: ActiveNode<T>) {
    const previous = this._active;

    this._active = node ?? SENTINEL_NODE;
    this.#updateActiveRows(previous);
    this._state.host.requestUpdate();
  }

  /** Updates only the rows entering or leaving the active state. */
  #updateActiveRows(previous: ActiveNode<T>): void {
    for (const row of this._dom.rows) {
      if (row.index === previous.row || row.index === this._active.row) {
        row.activeNode = activeNodeFor(this._active, row.index);
      }
    }
  }

  /** Moves DOM focus onto the active cell when it is rendered (roving focus). */
  async #focusActiveCell(): Promise<void> {
    const node = this._active;
    let row = this.queryRowByIndex(node.row);

    // Row not rendered yet: wait for layout.
    if (!row) {
      await this._virtualizer?.layoutComplete;
      row = this.queryRowByIndex(node.row);
    }

    await row?.updateComplete;

    // A newer navigation replaced this one during the render wait.
    if (node !== this._active) {
      return;
    }

    this.#queryCell(node)?.focus(NO_SCROLL);
  }

  constructor(
    protected _state: StateController<T>,
    protected _dom: GridDOMController<T>
  ) {
    this._state.host.addController(this);
  }

  public hostDisconnected() {
    this.active = SENTINEL_NODE as ActiveNode<T>;
  }

  public navigate(event: KeyboardEvent) {
    const from = this._active === SENTINEL_NODE ? undefined : this._active;
    const columns = this._columns.map((column) => column.field);
    const node = nextCell(from, event.key, { columns, rows: this._state.host.totalItems });

    if (!node) {
      return;
    }

    event.preventDefault();
    this.active = node;

    if (COLUMN_KEYS.has(event.key)) {
      this.scrollToCell(node);
    } else {
      this._virtualizer?.scrollToIndex(node.row, SCROLL_NEAREST);
    }

    this.#focusActiveCell();
  }

  public async navigateTo(row: number, options?: NavigateToOptions<T>) {
    const { column, activate } = options ?? {};

    if (activate) {
      // Without an explicit column, activation keeps the one from `nextNode`.
      this.active = Object.assign(this.nextNode, column ? { row, column } : { row });
    }

    await this._virtualizer?.scrollToIndex(row, SCROLL_NEAREST);

    if (column) {
      this.scrollToCell({ row, column });
    }
  }
}
