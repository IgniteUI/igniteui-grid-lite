import { ContextProvider } from '@lit/context';
import {
  θaddThemingController as addThemingController,
  IgcVirtualScrollComponent,
  type VirtualScrollItemTemplate,
} from 'igniteui-webcomponents';
import { html, nothing, type PropertyValues } from 'lit';
import { eventOptions, property, state } from 'lit/decorators.js';
import { cache } from 'lit/directives/cache.js';
import { live } from 'lit/directives/live.js';
import { styleMap } from 'lit/directives/style-map.js';
import { addBodyOverlay } from '../controllers/body-overlay.js';
import { createDomController } from '../controllers/dom.js';
import { HeaderStateProvider, headerActions } from '../controllers/header-state.js';
import { addLoading } from '../controllers/loading.js';
import { addLocale } from '../controllers/locale.js';
import { DataPipeline } from '../controllers/pipeline.js';
import { createStateController } from '../controllers/state.js';
import { addA11y, headerRowsFor } from '../internal/a11y.js';
import { DEFAULT_SORT_MODE } from '../internal/constants.js';
import { COLUMN_UPDATE_CONTEXT } from '../internal/context.js';
import { getElementFromEventPath } from '../internal/element-from-event-path.js';
import { createCellText } from '../internal/format.js';
import { EventEmitterBase } from '../internal/mixins/event-emitter.js';
import { registerComponent } from '../internal/register.js';
import { GRID_TAG } from '../internal/tags.js';
import type {
  BaseColumnConfiguration,
  ColumnConfiguration,
  DataPipelineConfiguration,
  GridLiteSortingOptions,
  Keys,
  NavigateToOptions,
} from '../internal/types.js';
import { asArray, isNumber, setColumnsFromData, visibleColumns } from '../internal/utils.js';
import { watch } from '../internal/watch.js';
import type { FilterExpression, ResolvedFilterGroup } from '../operations/filter/types.js';
import type { SortingExpression } from '../operations/sort/types.js';
import { styles as base } from '../styles/themes/grid.base.css.js';
import { all } from '../styles/themes/grid-themes.js';
import { styles as shared } from '../styles/themes/shared/grid.common.css.js';
import IgcGridLiteCell from './cell.js';
import { IgcGridLiteColumn } from './column.js';
import IgcFilterRow from './filter-row.js';
import IgcGridLiteHeaderRow from './header-row.js';
import IgcGridLiteRow from './row.js';

/**
 * Event object for the filtering event of the grid.
 */
export interface IgcFilteringEvent<T extends object = any> {
  /**
   * The target column for the filter operation.
   */
  key: Keys<T>;

  /**
   * The filter expression(s) to apply.
   */
  expressions: FilterExpression<T>[];

  /**
   * The type of modification which will be applied to the filter
   * state of the column.
   *
   * @remarks
   * `add` - a new filter expression will be added to the state of the column.
   * `modify` - an existing filter expression will be modified.
   * `remove` - the expression(s) will be removed from the state of the column.
   */
  type: 'add' | 'modify' | 'remove';
}

/**
 * Event object for the filtered event of the grid.
 */
export interface IgcFilteredEvent<T extends object = any> {
  /**
   * The target column for the filter operation.
   */
  key: Keys<T>;

  /**
   * The filter state of the column after the operation.
   */
  state: FilterExpression<T>[];
}

/**
 * Events for the igc-grid-lite.
 */
export interface IgcGridLiteEventMap<T extends object = any> {
  /**
   * Emitted when sorting is initiated through the UI.
   * Returns the sort expression which will be used for the operation.
   *
   * @remarks
   * The event is cancellable which prevents the operation from being applied.
   * The expression can be modified prior to the operation running.
   *
   * @event
   */
  sorting: CustomEvent<SortingExpression<T, any>>;
  /**
   * Emitted when a sort operation initiated through the UI has completed.
   * Returns the sort expression used for the operation.
   *
   * @event
   */
  sorted: CustomEvent<SortingExpression<T, any>>;
  /**
   * Emitted when filtering is initiated through the UI.
   *
   * @remarks
   * The event is cancellable which prevents the operation from being applied.
   * The expression can be modified prior to the operation running.
   *
   * @event
   */
  filtering: CustomEvent<IgcFilteringEvent<T>>;
  /**
   * Emitted when a filter operation initiated through the UI has completed.
   * Returns the filter state for the affected column.
   *
   * @event
   */
  filtered: CustomEvent<IgcFilteredEvent<T>>;
}

/**
 * IgcGridLite is a web component for displaying data in a tabular format quick and easy.
 *
 * Out of the box it provides row virtualization, sort and filter operations (client and server side),
 * the ability to template cells and headers and column hiding.
 *
 * @element igc-grid-lite
 *
 * @fires sorting - Emitted when sorting is initiated through the UI.
 * @fires sorted - Emitted when a sort operation initiated through the UI has completed.
 * @fires filtering - Emitted when filtering is initiated through the UI.
 * @fires filtered - Emitted when a filter operation initiated through the UI has completed.
 *
 * @slot loading - Shown over the body while loading. Default: an indeterminate circular progress.
 * @slot empty - Shown when the grid has no records. Default: "No records".
 * @slot no-matches - Shown when the applied filters match no records. Default: the `empty` content, else "No matching records".
 *
 * @csspart loading - The scrim over the body while loading.
 * @csspart empty - The message row of `empty` and `no-matches`.
 *
 * @cssstate loading - `loading` is set, or a remote data hook has been running for a moment. Takes priority over `empty` and `no-matches`.
 * @cssstate empty - No records and no applied filters.
 * @cssstate no-matches - The applied filters match no records.
 *
 */
export class IgcGridLite<T extends object = any> extends EventEmitterBase<IgcGridLiteEventMap<T>> {
  public static get tagName() {
    return GRID_TAG;
  }

  public static override styles = [base, shared];

  public static register(): void {
    registerComponent(
      IgcGridLite,
      IgcGridLiteColumn,
      IgcVirtualScrollComponent,
      IgcGridLiteRow,
      IgcGridLiteHeaderRow
    );
  }

  private readonly _a11y = addA11y(this, 'grid');
  private readonly _overlay = addBodyOverlay(this);
  private readonly _localeController = addLocale(this);

  protected readonly _domController = createDomController<T>(this);
  protected readonly _stateController = createStateController(this, this._domController);
  private readonly _loadingController = addLoading(this);
  private readonly _pipeline = new DataPipeline<T>(
    this,
    (view, query) => {
      this._viewFilters = query.filtering;
      this._dataState = view;
    },
    (activity) => {
      this._loadingController.activity = activity;
    }
  );

  /** What the headers read and do. Synced in `update()`. */
  private readonly _headerState = new HeaderStateProvider<T>(
    this,
    headerActions(this._stateController)
  );

  protected readonly _columnUpdateProvider = new ContextProvider(this, {
    context: COLUMN_UPDATE_CONTEXT,
    initialValue: ((config: BaseColumnConfiguration<T>) => {
      this._model.patchColumns(asArray(config));
    }) as any,
  });

  @state()
  protected _dataState: T[] = [];

  /** Filters of `_dataState`. Newer ones may still run. `@state`: a hook may return the same array. */
  @state()
  private _viewFilters: ResolvedFilterGroup<T>[] = [];

  /** The pipeline input. A copy per data change: `requestUpdate('data')` after an in-place change runs it. */
  private _source: T[] = [];

  /** The filters the scroll was last reset for. */
  private _filtering?: ResolvedFilterGroup<T>[];

  private get _model() {
    return this._stateController.model;
  }

  /**
   * Resolves once the latest pipeline run renders. `sorted` and `filtered` await it.
   *
   * @internal
   */
  public get _pipelineComplete(): Promise<boolean> {
    // A pending update starts the run. The view renders in the update after it.
    return this.updateComplete.then(() => this._pipeline.settled).then(() => this.updateComplete);
  }

  @property({ type: Boolean, reflect: true, attribute: 'adopt-root-styles' })
  public adoptRootStyles = false;

  /** The data source for the grid. */
  @property({ attribute: false })
  public data: T[] = [];

  /**
   * Whether the grid will try to "resolve" its column configuration based on the passed
   * data source.
   *
   * @remarks
   * This is usually executed on initial rendering in the DOM. It depends on having an existing data source
   * to infer the column configuration for the grid.
   * Passing an empty data source or having a late bound data source (such as a HTTP request) will usually
   * result in empty column configuration for the grid.
   *
   * This property is ignored if any existing column configuration already exists in the grid.
   *
   * In a scenario where you want to bind a new data source and still keep the auto-generation behavior,
   * make sure to reset the column collection of the grid before passing in the new data source.
   *
   * @example
   * ```typescript
   * // assuming autoGenerate is set to true
   * grid.columns = [];
   * grid.data = [...];
   * ```
   *
   * @attr auto-generate
   */
  @property({ type: Boolean, attribute: 'auto-generate' })
  public autoGenerate = false;

  /** Sort configuration property for the grid. */
  @property({ attribute: false })
  public sortingOptions: GridLiteSortingOptions = {
    mode: DEFAULT_SORT_MODE,
  };

  /**
   * Configuration object which controls remote data operations for the grid.
   */
  @property({ attribute: false })
  public dataPipelineConfiguration!: DataPipelineConfiguration<T>;

  /**
   * The locale of the column `formatOptions`, e.g. `de-DE`.
   *
   * @remarks
   * Without it, or when invalid, the grid follows the Ignite UI global locale:
   * the last `setCurrentI18n` or `<html lang>` change, `en-US` by default.
   *
   * @attr locale
   */
  @property()
  public locale?: string;

  /**
   * Shows the loading overlay over the body, e.g. while fetching `data`.
   *
   * @remarks
   * Remote data hooks show it on their own after a moment. This property reads back only what you set.
   *
   * @attr loading
   */
  @property({ type: Boolean })
  public loading = false;

  /**
   * Set the sort state for the grid.
   */
  public set sortingExpressions(expressions: SortingExpression<T>[]) {
    this._model.sort(expressions, 'replace');
  }

  /**
   * Get the sort state for the grid.
   */
  @property({ attribute: false })
  public get sortingExpressions(): SortingExpression<T>[] {
    return this._model.sorting;
  }

  /**
   * Set the filter state for the grid.
   */
  public set filterExpressions(expressions: FilterExpression<T>[]) {
    this._model.filter(expressions, 'replace');
  }

  /**
   * Get the filter state for the grid.
   */
  @property({ attribute: false })
  public get filterExpressions(): FilterExpression<T>[] {
    return this._model.filtering;
  }

  /**
   * Sets the column configuration for the grid.
   *
   * @remarks
   * Passing an empty collection resets the columns, which - with `autoGenerate` -
   * lets the next data source binding re-generate them.
   */
  public set columns(configuration: ColumnConfiguration<T>[]) {
    this._model.setColumns(asArray(configuration));
  }

  /**
   * Returns the column configuration of the grid.
   */
  public get columns(): ColumnConfiguration<T>[] {
    return this._stateController.columns.map((col) => ({ ...col }));
  }

  /**
   * Returns the collection of rendered row elements in the grid.
   *
   * @remarks
   * Since the grid has virtualization, this property returns only the currently rendered
   * chunk of elements in the DOM.
   */
  public get rows() {
    return this._domController.rows;
  }

  /**
   * Returns the state of the data source after sort/filter operations
   * have been applied.
   */
  public get dataView(): ReadonlyArray<T> {
    return this._dataState;
  }

  /**
   * The total number of items in the {@link IgcGridLite.dataView} collection.
   */
  public get totalItems(): number {
    return this._dataState.length;
  }

  @watch('data')
  protected dataChanged() {
    this._source = [...this.data];
    this._dataState = this._source;

    // Before the first update the slot is empty: `firstUpdated` generates the columns.
    if (this.hasUpdated && !this._hasAssignedColumns()) {
      this._generateColumns();
    }
  }

  constructor() {
    super();

    addThemingController(this, all);
  }

  /** Columns the row renderer was built from. */
  private _rowColumns?: ColumnConfiguration<T>[];

  /** Locale the row renderer was built with. */
  private _rowLocale?: string;

  protected override willUpdate(props: PropertyValues<this>): void {
    const { columns } = this._stateController;

    if (props.has('locale')) {
      this._localeController.locale = this.locale;
    }

    const { locale } = this._localeController;

    this._domController.setColumns(columns);

    // A new `itemTemplate` re-renders every visible row: rebuild only on row input change.
    if (
      columns !== this._rowColumns ||
      locale !== this._rowLocale ||
      props.has('adoptRootStyles')
    ) {
      this._rowColumns = columns;
      this._rowLocale = locale;
      this._renderRow = this._createRowRenderer(columns, locale);
    }
  }

  /** After `willUpdate`, where a data change may change the query. */
  protected override update(props: PropertyValues<this>): void {
    this._resetScroll();
    this._pipeline.run(this._source, this._model.query);
    this._syncOverlay();

    // Headers re-render only when one of these values changed.
    const { resizing, filterEditor } = this._stateController;
    this._headerState.sync({
      sorting: this._model.query.sorting,
      sortMode: this.sortingOptions.mode,
      resizing: resizing.indicatorActive,
      filterEditor: filterEditor.column,
    });

    super.update(props);
  }

  protected override firstUpdated(): void {
    this.updateComplete.then(() => {
      if (this.autoGenerate && !this._hasAssignedColumns()) {
        this._generateColumns();
      }
    });
  }

  /** The column elements assigned to the slot, either direct or nested in a container. */
  private _assignedColumns(): Element[] {
    const slot = this.renderRoot.querySelector('slot:not([name])') as HTMLSlotElement;
    const tag = IgcGridLiteColumn.tagName;

    return slot
      .assignedElements({ flatten: true })
      .flatMap((el) => (el.matches(tag) ? el : Array.from(el.querySelectorAll(tag))));
  }

  private _hasAssignedColumns(): boolean {
    return this._assignedColumns().length > 0;
  }

  /** Needs `autoGenerate` and data. */
  private _generateColumns(): void {
    if (!this.autoGenerate || this.data.length === 0) {
      return;
    }

    this._model.setColumns(setColumnsFromData(this.data[0]));
  }

  /** After the run: the `data` watcher sets the shown view, and the run reports a remote hook. */
  private _syncOverlay(): void {
    const { columns } = this._stateController;
    this._loadingController.loading = this.loading;

    this._overlay.sync({
      records: this._dataState.length,
      filters: this._viewFilters,
      load: this._loadingController.state,
    });

    // Header, data and overlay rows. Only visible columns are indexed.
    this._a11y.set({
      ariaRowCount: `${headerRowsFor(columns) + this._dataState.length + this._overlay.ariaRows}`,
      ariaColCount: `${visibleColumns(columns).length}`,
      ariaBusy: this._overlay.ariaBusy,
    });
  }

  /** HACK: a large scrollTop plus a heavy filter broke the scroll position. Reset it per filter change. */
  private _resetScroll(): void {
    const { filtering } = this._model.query;

    if (filtering === this._filtering) {
      return;
    }

    this._filtering = filtering;
    this._domController.resetScrollPosition();
  }

  private _handleSlotChange(): void {
    this._model.setColumns(this._assignedColumns() as unknown as ColumnConfiguration<T>[]);
  }

  /**
   * Performs a filter operation in the grid based on the passed expression(s).
   */
  public filter(config: FilterExpression<T> | FilterExpression<T>[]): void {
    this._model.filter(asArray(config), 'append');
  }

  /**
   * Performs a sort operation in the grid based on the passed expression(s).
   */
  public sort(expressions: SortingExpression<T> | SortingExpression<T>[]) {
    this._model.sort(asArray(expressions), 'merge');
  }

  /**
   * Resets the current sort state of the control.
   */
  public clearSort(key?: Keys<T>): void {
    this._model.clear('sort', key);
  }

  /**
   * Resets the current filter state of the control.
   */
  public clearFilter(key?: Keys<T>): void {
    this._model.clear('filter', key);
  }

  /**
   * Navigates to a position in the grid based on provided row index and column field.
   * @param row The row index to navigate to
   * @param options The column field to navigate to and whether to activate the cell
   */
  public async navigateTo(row: number, options?: NavigateToOptions<T>): Promise<void>;
  /**
   * Navigates to a position in the grid based on provided row index and column field.
   * @param row The row index to navigate to
   * @param column The column field to navigate to, if any
   * @param activate Optionally also activate the navigated cell
   * @deprecated Use `navigateTo(row, options)` instead.
   */
  public async navigateTo(row: number, column?: Keys<T>, activate?: boolean): Promise<void>;
  public async navigateTo(
    row: number,
    columnOrOptions?: Keys<T> | NavigateToOptions<T>,
    activate?: boolean
  ): Promise<void> {
    // Normalize the deprecated positional form into options.
    const options =
      typeof columnOrOptions === 'object' ? columnOrOptions : { column: columnOrOptions, activate };

    await this._stateController.activeCell.navigateTo(row, options);
  }

  /**
   * Returns a {@link ColumnConfiguration} for a given column.
   */
  public getColumn(id: Keys<T> | number): ColumnConfiguration<T> | undefined {
    const columns = this._stateController.columns;
    return isNumber(id) ? columns[id] : columns.find((column) => column.field === id);
  }

  @eventOptions({ capture: true })
  protected _bodyClickHandler(event: PointerEvent): void {
    const target = getElementFromEventPath<IgcGridLiteCell<T>>(IgcGridLiteCell.tagName, event);

    if (!target) {
      return;
    }

    this._stateController.activeCell.click({ column: target.column.field, row: target.row.index });
  }

  protected _bodyKeydownHandler(event: KeyboardEvent): void {
    const [origin] = event.composedPath();

    // Only keys from the body or a cell navigate. Templated content keeps its keys.
    if (origin !== event.currentTarget && !(origin instanceof IgcGridLiteCell)) {
      return;
    }

    if (this._stateController.activeCell.press(event.key)) {
      event.preventDefault();
    }
  }

  /** Rebuilt in {@link IgcGridLite.willUpdate}. */
  protected _renderRow!: VirtualScrollItemTemplate<T>;

  private _createRowRenderer(
    columns: ColumnConfiguration<T>[],
    locale: string
  ): VirtualScrollItemTemplate<T> {
    const cellText = createCellText(columns, locale);

    // Reads the active cell per call: activation must not rebuild the renderer.
    // `live`: a recycled row must not keep a column `markActive` wrote.
    return ({ value, index, isLast }) => html`
      <igc-grid-lite-row
        part="row"
        exportparts="cell"
        style=${styleMap(this._domController.columnSizes)}
        .adoptRootStyles=${this.adoptRootStyles}
        .index=${index}
        .last=${isLast}
        .activeColumn=${live(this._stateController.activeCell.columnAt(index))}
        .data=${value}
        .columns=${columns}
        ._cellText=${cellText}
      ></igc-grid-lite-row>
    `;
  }

  protected _renderHeaderRow() {
    return html`
      <igc-grid-lite-header-row
        tabindex="0"
        style=${styleMap(this._domController.columnSizes)}
        .adoptRootStyles=${this.adoptRootStyles}
        .columns=${this._stateController.columns}
      ></igc-grid-lite-header-row>
    `;
  }

  protected _renderBody() {
    // The body is the tab stop. Focus roves to the active cell:
    // `aria-activedescendant` cannot cross the row shadow roots.
    return html`
      <igc-virtual-scroll
        role="rowgroup"
        .overScan=${10}
        tabindex="0"
        .data=${this._dataState}
        .itemTemplate=${this._renderRow}
        @click=${this._bodyClickHandler}
        @keydown=${this._bodyKeydownHandler}
      ></igc-virtual-scroll>
    `;
  }

  protected _renderFilterRow() {
    const filterable = this._stateController.columns.some((column) => column.filterable);

    // Registered on first use: see IgcFilterRow.
    if (filterable) {
      IgcFilterRow.register();
    }

    return cache(
      filterable
        ? html`<igc-grid-lite-filter-row
            style=${styleMap(this._domController.columnSizes)}
            .state=${this._stateController.filterEditor.state}
          ></igc-grid-lite-filter-row>`
        : nothing
    );
  }

  protected override render() {
    return html`
      <slot part="column-sink" @slotchange=${this._handleSlotChange}></slot>
      ${this._stateController.resizing.renderIndicator()} ${this._renderHeaderRow()}
      ${this._renderFilterRow()} ${this._renderBody()}
      ${this._overlay.render(this._stateController.columns)}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    [IgcGridLite.tagName]: IgcGridLite;
  }
}
