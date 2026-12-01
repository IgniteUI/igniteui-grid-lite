import { ContextEvent, consume } from '@lit/context';
import { css, LitElement, nothing, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { COLUMN_UPDATE_CONTEXT } from '../internal/context.js';
import { registerComponent } from '../internal/register.js';
import { GRID_COLUMN_TAG } from '../internal/tags.js';
import type {
  BaseColumnConfiguration,
  ColumnFormatter,
  ColumnSortConfiguration,
  DataType,
  IgcCellContext,
  IgcHeaderContext,
  Keys,
} from '../internal/types.js';

const FORMAT_OPTIONS_ATTR = 'format-options';

/** A JSON object, e.g. '{"style":"percent"}'. Anything else: `undefined`. */
function parseObject(json: string): object | undefined {
  try {
    const parsed = JSON.parse(json);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : undefined;
  } catch {
    return undefined;
  }
}

/** Reads `format-options`. Anything but a JSON object warns and formats nothing. */
function parseFormatOptions(json: string | null): Intl.NumberFormatOptions | undefined {
  if (json === null) {
    return undefined;
  }

  const options = parseObject(json);

  if (!options) {
    // biome-ignore lint/suspicious/noConsole: the attribute is user input that silently does nothing
    console.warn(`'${FORMAT_OPTIONS_ATTR}' takes a JSON object, not ${json}. Ignored.`);
  }

  return options;
}

/**
 * @element igc-grid-lite-column
 */
export class IgcGridLiteColumn<T extends object = any>
  extends LitElement
  implements BaseColumnConfiguration<T>
{
  public static get tagName() {
    return GRID_COLUMN_TAG;
  }

  public static override styles = css`
    :host {
      display: none;
      contain: strict;
    }
  `;

  public static register(): void {
    registerComponent(IgcGridLiteColumn);
  }

  /** Callback context to notify the parent grid about configuration changes */
  @consume({ context: COLUMN_UPDATE_CONTEXT })
  protected _setConfig?: (config: BaseColumnConfiguration<T>) => void;

  /** The field from the data for this column. */
  @property()
  public field!: Keys<T>;

  /** The data type of the column's values. */
  @property({ attribute: 'data-type' })
  public dataType?: DataType = 'string';

  /** The header text of the column. */
  @property()
  public header?: string;

  /** The width of the column. */
  @property()
  public width?: string;

  /** Indicates whether the column is hidden. */
  @property({ type: Boolean })
  public override hidden = false;

  /** Indicates whether the column is resizable. */
  @property({ type: Boolean })
  public resizable = false;

  /** Indicates whether the column is sortable. */
  @property({ type: Boolean })
  public sortable = false;

  /** Whether sort operations will be case sensitive. */
  @property({ type: Boolean, attribute: 'sorting-case-sensitive' })
  public sortingCaseSensitive = false;

  /** Sort configuration for the column (e.g., custom comparer). */
  @property({ attribute: false })
  public sortConfiguration?: ColumnSortConfiguration<T>;

  /** Indicates whether the column is filterable. */
  @property({ type: Boolean })
  public filterable = false;

  /** Whether filter operations will be case sensitive. */
  @property({ type: Boolean, attribute: 'filtering-case-sensitive' })
  public filteringCaseSensitive = false;

  /** Custom header template for the column. */
  @property({ attribute: false })
  public headerTemplate?: (params: IgcHeaderContext<T>) => unknown;

  /** Custom cell template for the column. */
  @property({ attribute: false })
  public cellTemplate?: (params: IgcCellContext<T, any>) => unknown;

  /**
   * Turns a cell value into the text the cell shows. Takes precedence over `formatOptions`.
   * Sorting and filtering use the raw value: `'US'` shown as `'United States'` does not match the filter term `'United'`.
   */
  @property({ attribute: false })
  public formatter?: ColumnFormatter<T, any>;

  /**
   * `Intl.NumberFormat` options for the cell text of a `number` column.
   *
   * @attr format-options - JSON, e.g. `format-options='{"style":"percent"}'`.
   */
  @property({
    attribute: FORMAT_OPTIONS_ATTR,
    converter: { fromAttribute: parseFormatOptions },
  })
  public formatOptions?: Intl.NumberFormatOptions;

  protected override update(props: PropertyValues<this>): void {
    if (this.hasUpdated && props.size > 0) {
      if (!this._setConfig) {
        this._requestSetConfig();
      }

      this._setConfig?.(this);
    }

    super.update(props);
  }

  /** The grid may upgrade after connect: ask for its callback again. */
  private _requestSetConfig(): void {
    this.dispatchEvent(
      new ContextEvent(COLUMN_UPDATE_CONTEXT, this, (setConfig) => {
        this._setConfig = setConfig as unknown as typeof this._setConfig;
      })
    );
  }

  protected override render(): unknown {
    return nothing;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    [IgcGridLiteColumn.tagName]: IgcGridLiteColumn;
  }
}
