import { html, LitElement, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { addA11y, headerRowsFor } from '../internal/a11y.js';
import { type CellText, createCellText } from '../internal/format.js';
import { registerComponent } from '../internal/register.js';
import { addStates } from '../internal/states.js';
import { GRID_ROW_TAG } from '../internal/tags.js';
import type { ColumnConfiguration, Keys } from '../internal/types.js';
import { resolveFieldValue, visibleColumns } from '../internal/utils.js';
import { styles } from '../styles/body-row/body-row.css.js';
import IgcGridLiteCell from './cell.js';

const ACTIVE_ROW_Z_INDEX = '3';

type RowState = 'odd' | 'even' | 'last';

/**
 * @cssstate odd - Odd data record, 1-based: the first is odd.
 * @cssstate even - Even data record.
 * @cssstate last - Last data record. No divider.
 */
export default class IgcGridLiteRow<T extends object> extends LitElement {
  public static get tagName() {
    return GRID_ROW_TAG;
  }
  public static override styles = styles;

  public static register(): void {
    registerComponent(IgcGridLiteRow, IgcGridLiteCell);
  }

  private readonly _a11y = addA11y(this, 'row');
  private readonly _states = addStates<RowState>(this);

  @property({ attribute: false })
  public adoptRootStyles = false;

  @property({ attribute: false })
  public data?: T;

  @property({ attribute: false })
  public columns: Array<ColumnConfiguration<T>> = [];

  /** Set on the active row only. */
  @property({ attribute: false })
  public activeColumn?: Keys<T>;

  @property({ attribute: false })
  public index = -1;

  /** Set by the grid: the row does not know the data length. */
  @property({ attribute: false })
  public last = false;

  /**
   * Set by the grid: the formatted text of each cell.
   *
   * @internal
   */
  @property({ attribute: false })
  public _cellText: CellText<T> = createCellText([]);

  public get cells(): IgcGridLiteCell<T>[] {
    return Array.from(
      this.renderRoot.querySelectorAll<IgcGridLiteCell<T>>(IgcGridLiteCell.tagName)
    );
  }

  protected override update(props: PropertyValues<this>): void {
    // Data rows come after the header rows in the 1-based row index space.
    this._a11y.set({ ariaRowIndex: `${this.index + headerRowsFor(this.columns) + 1}` });

    // 1-based stripes: index 0 is odd.
    const even = this.index % 2 === 1;
    this._states.set({ odd: !even, even, last: this.last });

    super.update(props);
  }

  protected override updated(): void {
    // The active row paints above its neighbors so that the focus outline is not
    // clipped. Set after commit: the first render writes the full style attribute.
    this.style.zIndex = this.activeColumn === undefined ? '' : ACTIVE_ROW_Z_INDEX;
  }

  protected override render() {
    const data = this.data ?? ({} as T);

    const columns = visibleColumns(this.columns);

    return html`
      ${repeat(
        columns,
        (column) => column.field,
        // `formattedValue` per row render: a `formatter` may read other record fields,
        // which a recycled cell with an equal `value` would not see.
        (column, colIndex) => html`
          <igc-grid-lite-cell
            part="cell"
            ._colIndex=${colIndex + 1}
            .adoptRootStyles=${this.adoptRootStyles}
            .active=${this.activeColumn === column.field}
            .column=${column}
            .cellTemplate=${column.cellTemplate}
            .row=${this}
            .rowIndex=${this.index}
            .value=${resolveFieldValue(data, column.field)}
            .formattedValue=${this._cellText(column.field, data)}
          ></igc-grid-lite-cell>
        `
      )}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    [IgcGridLiteRow.tagName]: IgcGridLiteRow<object>;
  }
}
