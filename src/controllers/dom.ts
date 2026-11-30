import { IgcVirtualScrollComponent } from 'igniteui-webcomponents';
import type { ReactiveController } from 'lit';
import type { StyleInfo } from 'lit/directives/style-map.js';
import type IgcGridLiteRow from '../components/row.js';
import { addBodyFocus } from '../internal/body-focus.js';
import { FOCUS_WITHIN, NO_SCROLL, SCROLL_STATE_CHANGE } from '../internal/constants.js';
import { registerGridIcons } from '../internal/icon-registry.js';
import { GRID_ROW_TAG } from '../internal/tags.js';
import type { ActiveNode, ColumnConfiguration, GridHost, Keys } from '../internal/types.js';
import { applyColumnWidths } from '../internal/utils.js';

const SCROLLBAR_OFFSET_VAR = '--scrollbar-offset';

/** Minimal scroll that shows the target. */
const SCROLL_NEAREST: ScrollIntoViewOptions = { block: 'nearest' };

/** The active column a row at `index` shows: only the active row has one. */
export function activeColumnAt<T>(
  node: ActiveNode<T> | undefined,
  index: number
): Keys<T> | undefined {
  return node?.row === index ? node.column : undefined;
}

/**
 * Grid DOM access: render root queries, column track sizes, scrollbar offset, body focus,
 * and the active cell's scroll, focus and row marks.
 */
class GridDOMController<T extends object> implements ReactiveController {
  protected readonly _host: GridHost<T>;

  #observed?: IgcVirtualScrollComponent;
  #listeners?: AbortController;

  /** Last written offset in pixels. -1 means not measured yet. */
  #scrollOffset = -1;
  #pendingFrame?: number;

  /** The column configuration `columnSizes` was derived from. */
  #columns?: ColumnConfiguration<T>[];

  #onScrollbarChange = (): void => {
    if (this.#pendingFrame !== undefined) {
      return;
    }

    this.#pendingFrame = requestAnimationFrame(() => {
      this.#pendingFrame = undefined;
      this.#applyScrollOffset();
    });
  };

  constructor(host: GridHost<T>) {
    this._host = host;
    this._host.addController(this);
  }

  public columnSizes: StyleInfo = {};

  public get rows(): IgcGridLiteRow<T>[] {
    return Array.from(this._host.renderRoot.querySelectorAll<IgcGridLiteRow<T>>(GRID_ROW_TAG));
  }

  public get virtualizer(): IgcVirtualScrollComponent | null {
    return this._host.renderRoot.querySelector(IgcVirtualScrollComponent.tagName);
  }

  public hostConnected(): void {
    registerGridIcons();

    // The virtualizer is part of the host template. Observe it after the first render.
    this._host.updateComplete.then(() => {
      this.#observeVirtualizer();
    });
  }

  public hostDisconnected(): void {
    if (this.#pendingFrame !== undefined) {
      cancelAnimationFrame(this.#pendingFrame);
      this.#pendingFrame = undefined;
    }

    this.#listeners?.abort();
    this.#observed = undefined;
  }

  /**
   * Tracks scrollbar toggles (range change, content box resize) without a forced
   * layout per host update. Also keeps body focus across row recycling.
   */
  #observeVirtualizer(): void {
    const virtualizer = this.virtualizer;

    if (!virtualizer || virtualizer === this.#observed) {
      return;
    }

    this.#observed = virtualizer;
    this.#listeners = new AbortController();

    const { signal } = this.#listeners;
    addBodyFocus(virtualizer, signal);
    virtualizer.addEventListener(SCROLL_STATE_CHANGE, this.#onScrollbarChange, { signal });

    const resizeObserver = new ResizeObserver(this.#onScrollbarChange);
    resizeObserver.observe(virtualizer);
    signal.addEventListener('abort', () => resizeObserver.disconnect());
  }

  /** Writes the scrollbar offset CSS variable only when the measurement changed. */
  #applyScrollOffset(): void {
    const virtualizer = this.#observed;
    const offset = virtualizer ? virtualizer.offsetWidth - virtualizer.clientWidth : 0;

    if (offset === this.#scrollOffset) {
      return;
    }

    this.#scrollOffset = offset;
    this._host.style.setProperty(SCROLLBAR_OFFSET_VAR, `${offset}px`);
  }

  /** Scrolls the data area back to the top. */
  public resetScrollPosition(): void {
    this.virtualizer?.scrollTo({ top: 0 });
  }

  public async scrollToRow(index: number): Promise<void> {
    await this.virtualizer?.scrollToIndex(index, SCROLL_NEAREST);
  }

  /** No-op while the cell is not rendered. */
  public scrollToCell(node: ActiveNode<T>): void {
    this.#cell(node)?.scrollIntoView(SCROLL_NEAREST);
  }

  /** Resolves once the row is rendered and updated, or layout settled without it. */
  public async whenRendered(index: number): Promise<void> {
    let row = this.#row(index);

    if (!row) {
      await this.virtualizer?.layoutComplete;
      row = this.#row(index);
    }

    await row?.updateComplete;
  }

  /** Focus announces the cell. Focusable templated content keeps the focus. */
  public focusCell(node: ActiveNode<T>): void {
    const cell = this.#cell(node);

    if (cell && !cell.matches(FOCUS_WITHIN)) {
      cell.focus(NO_SCROLL);
    }
  }

  /**
   * Updates the rendered rows leaving or entering the active state. The virtualizer
   * does not re-render rows on a grid update. Rows rendered later read it themselves.
   */
  public markActive(previous: ActiveNode<T> | undefined, next: ActiveNode<T>): void {
    for (const row of this.rows) {
      if (row.index === previous?.row || row.index === next.row) {
        row.activeColumn = activeColumnAt(next, row.index);
      }
    }
  }

  #row(index: number): IgcGridLiteRow<T> | undefined {
    return this.rows.find((row) => row.index === index);
  }

  #cell(node: ActiveNode<T>) {
    return this.#row(node.row)?.cells.find((cell) => cell.column.field === node.column);
  }

  /** Re-derives the column track sizes. Column configs are immutable: same array, same sizes. */
  public setColumns(columns: ColumnConfiguration<T>[]): void {
    if (columns === this.#columns) {
      return;
    }

    this.#columns = columns;
    this.columnSizes = applyColumnWidths(columns);
  }
}

function createDomController<T extends object>(host: GridHost<T>): GridDOMController<T> {
  return new GridDOMController<T>(host);
}

export type { GridDOMController };
export { createDomController };
