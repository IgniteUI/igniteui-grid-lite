import { consume } from '@lit/context';
import {
  θaddAdoptedStylesController as addAdoptedStylesController,
  θaddThemingController as addThemingController,
  IgcButtonComponent,
  IgcChipComponent,
  IgcDropdownComponent,
  type IgcDropdownItemComponent,
  type IgcIconComponent,
  IgcInputComponent,
} from 'igniteui-webcomponents';
import { html, LitElement, nothing, type PropertyValues } from 'lit';
import { property, query } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import type { FilterEntry } from '../controllers/model.js';
import type { StateController } from '../controllers/state.js';
import { addA11y, FILTER_ROW_INDEX } from '../internal/a11y.js';
import { DEFAULT_COLUMN_CONFIG } from '../internal/constants.js';
import { GRID_STATE_CONTEXT } from '../internal/context.js';
import { registerComponent } from '../internal/register.js';
import { GRID_FILTER_ROW_TAG } from '../internal/tags.js';
import type { ColumnConfiguration, Keys, PropertyType } from '../internal/types.js';
import {
  getFilterOperandsFor,
  isString,
  resolveCondition,
  visibleColumns,
} from '../internal/utils.js';
import { watch } from '../internal/watch.js';
import type { FilterExpression, FilterOperation } from '../operations/filter/types.js';
import { styles } from '../styles/filter-row/filter-row.css.js';
import { all } from '../styles/themes/filtering-row-themes.js';

/** Expression count at which the preview collapses into one counted chip. */
const MAX_PREVIEW_CHIPS = 3;

/** Filter row accessible name. */
const FILTER_ROW_LABEL = 'Column filters';

type ExpressionChipProps<T> = {
  entry: FilterEntry<T>;
  selected: boolean;
  onRemove: (e: Event) => Promise<void>;
  onSelect: (e: Event) => Promise<void>;
};

function prefixedIcon(icon?: string) {
  return html`
    <igc-icon
      slot="prefix"
      name=${ifDefined(icon)}
      collection="internal"
    ></igc-icon>
  `;
}

export default class IgcFilterRow<T extends object> extends LitElement {
  public static get tagName() {
    return GRID_FILTER_ROW_TAG;
  }

  public static override styles = styles;

  /** Deferred by the grid until a filterable column shows: only this row uses the editors. */
  public static register() {
    registerComponent(
      IgcFilterRow,
      IgcButtonComponent,
      IgcChipComponent,
      IgcInputComponent,
      IgcDropdownComponent
    );
  }

  private readonly _adoptedStylesController = addAdoptedStylesController(this);

  @consume({ context: GRID_STATE_CONTEXT, subscribe: true })
  @property({ attribute: false })
  public state!: StateController<T>;

  protected get isNumeric() {
    return this.column.dataType === 'number';
  }

  protected get filterController() {
    return this.state.filtering;
  }

  /** The draft's condition as an operation. A draft of an API filter may name it. */
  protected get condition() {
    const { condition } = this.expression;

    return (
      isString(condition) ? resolveCondition(this.column, condition) : condition
    ) as FilterOperation<T>;
  }

  /** Drafts linked to the stored entry they edit. An unlinked draft adds on commit. */
  #links = new WeakMap<FilterExpression<T>, FilterEntry<T>>();

  /** The entry the draft edits, while it is still stored. */
  get #entry(): FilterEntry<T> | undefined {
    const entry = this.#links.get(this.expression);

    if (!entry) {
      return undefined;
    }

    return this.state.model.entries(entry.expression.key).includes(entry) ? entry : undefined;
  }

  @property({ attribute: false })
  public active = false;

  @query(IgcInputComponent.tagName)
  public input!: IgcInputComponent;

  @query('#condition')
  public conditionElement!: IgcIconComponent;

  @query(IgcDropdownComponent.tagName)
  public dropdown!: IgcDropdownComponent;

  @property({ attribute: false })
  public column: ColumnConfiguration<T> = DEFAULT_COLUMN_CONFIG as ColumnConfiguration<T>;

  @property({ attribute: false })
  public expression!: FilterExpression<T>;

  @property({ attribute: false })
  public adoptRootStyles = false;

  constructor() {
    super();

    // `role=grid` allows only rows and rowgroups, so no `search` landmark. Modeled
    // as the second header row: one `gridcell` per column.
    addA11y(this, 'row').set({
      ariaRowIndex: `${FILTER_ROW_INDEX}`,
      ariaLabel: FILTER_ROW_LABEL,
    });

    addThemingController(this, all, {
      themeChange: this._handleThemeChange,
    });
  }

  private get _shouldAdoptStyles(): boolean {
    return this.adoptRootStyles && this.column.headerTemplate != null;
  }

  private _handleThemeChange() {
    this._adoptedStylesController.invalidateCache(this.ownerDocument);
    this._adoptedStylesController.shouldAdoptStyles(this._shouldAdoptStyles);
  }

  protected override update(props: PropertyValues<this>): void {
    if (props.has('adoptRootStyles')) {
      this._adoptedStylesController.shouldAdoptStyles(this._shouldAdoptStyles);
    }

    super.update(props);
  }

  #setDefaultExpression() {
    this.expression = this.filterController.getDefaultExpression(this.column);
  }

  /** Edits a stored entry through a draft copy. */
  #editEntry(entry: FilterEntry<T>) {
    const draft = { ...entry.expression } as FilterExpression<T>;

    this.#links.set(draft, entry);
    this.expression = draft;
  }

  /** Commits a candidate of the draft. If not canceled, the draft follows it. */
  #commit(candidate: FilterExpression<T>, type: 'add' | 'modify') {
    const entry = this.filterController.filterWithEvent(candidate, type, this.#entry);

    if (!entry) {
      return;
    }

    // A `filtering` listener may have changed the candidate.
    Object.assign(this.expression, candidate);
    this.#links.set(this.expression, entry);
  }

  async #selectInput() {
    await this.updateComplete;
    this.input?.select();
  }

  #show() {
    this.active = true;
    this.#selectInput();
  }

  #handleConditionChanged(event: CustomEvent<IgcDropdownItemComponent>) {
    event.stopPropagation();

    const condition = resolveCondition(this.column, event.detail.value) as FilterOperation<
      PropertyType<T, keyof T>
    >;

    if (this.input.value || condition.unary) {
      this.#commit({ ...this.expression, condition }, 'modify');
    } else {
      // Nothing to filter by yet - the condition is only staged in the UI.
      this.expression.condition = condition;
    }

    this.requestUpdate();
  }

  #handleInput(event: CustomEvent<string>) {
    event.stopPropagation();

    const value = this.isNumeric ? Number.parseFloat(event.detail) : event.detail;
    const shouldUpdate = this.isNumeric ? !Number.isNaN(value as number) : !!value;

    const entry = this.#entry;

    if (shouldUpdate) {
      this.#commit({ ...this.expression, searchTerm: value as any }, entry ? 'modify' : 'add');
    } else if (entry) {
      this.filterController.removeExpression(entry);
    }

    this.requestUpdate();
  }

  #handleKeydown(event: KeyboardEvent) {
    event.stopPropagation();

    switch (event.key) {
      case 'Enter':
        this.input.value = '';
        this.#setDefaultExpression();
        return;
      case 'Escape':
        this.active = false;
        return;
    }
  }

  #handleResetClick() {
    this.filterController.removeAllExpressions(this.column.field);
    this.requestUpdate();
  }

  #openDropdownList() {
    this.dropdown.toggle(this.input);
  }

  #handleConditionKeydown(event: KeyboardEvent) {
    if (event.key !== 'Enter' && event.key !== ' ') {
      return;
    }

    // The trigger sits in the prefix slot of the input. The keystroke must not
    // reach the input and commit a filter behind the open dropdown.
    event.preventDefault();
    event.stopPropagation();

    this.#openDropdownList();
  }

  /** Header text of a column. Names the filter controls that act on it. */
  #nameFor(field: Keys<T>): string {
    const column = this.state.columns.find((each) => each.field === field);
    return String(column?.header ?? field);
  }

  @watch('active', { waitUntilFirstUpdate: true })
  protected activeChanged() {
    this.style.display = this.active ? 'flex' : '';

    if (!this.active) {
      this.column = DEFAULT_COLUMN_CONFIG as ColumnConfiguration<T>;
    }

    // The header row marks the column whose filter editor is open.
    this.state.updateObservers();
  }

  #chipCriteriaFor(entry: FilterEntry<T>) {
    return async (e: Event) => {
      e.stopPropagation();

      const criteria = entry.resolved.criteria === 'and' ? 'or' : 'and';
      const editing = this.#entry === entry;
      const committed = this.filterController.filterWithEvent(
        { ...entry.expression, criteria } as FilterExpression<T>,
        'modify',
        entry
      );

      // The draft of this chip must not revert the toggle on its next commit.
      if (committed && editing) {
        this.expression.criteria = criteria;
      }

      this.requestUpdate();
    };
  }

  #chipSelectFor(entry: FilterEntry<T>) {
    return async (e: Event) => {
      e.stopPropagation();
      this.#editEntry(entry);
      await this.#selectInput();
    };
  }

  #chipRemoveFor(entry: FilterEntry<T>) {
    return async (e: Event) => {
      e.stopPropagation();

      const editing = this.#entry === entry;
      this.filterController.removeExpression(entry);

      if (this.active && editing) {
        this.#setDefaultExpression();
        await this.updateComplete;
        this.input.focus();
      }

      this.requestUpdate();
    };
  }

  protected renderCriteriaButton(entry: FilterEntry<T>, index: number) {
    return index
      ? html`
          <igc-button
            variant="flat"
            @click=${this.#chipCriteriaFor(entry)}
          >
            ${entry.resolved.criteria}
          </igc-button>
        `
      : nothing;
  }

  protected renderExpressionChip(props: ExpressionChipProps<T>) {
    const { key, condition, searchTerm: term } = props.entry.resolved;
    const { name, unary } = condition;

    const prefix = html`<span slot="select"></span>${prefixedIcon(name)}`;

    // The chip names its actions in its shadow root. Resource strings are the only hook.
    const expression = `${this.#nameFor(key)} ${name} ${unary ? '' : term}`.trim();

    return html`
      <igc-chip
        selectable
        removable
        .resourceStrings=${{
          chip_remove: `Remove filter ${expression}`,
          chip_select: `Edit filter ${expression}`,
        }}
        ?selected=${props.selected}
        @igcRemove=${props.onRemove}
        @igcSelect=${props.onSelect}
      >
        ${prefix}${unary ? name : term}
      </igc-chip>
    `;
  }

  /** Chip list for a column's filter entries. `onSelectFor` builds each chip's select action. */
  #renderChips(
    entries: FilterEntry<T>[],
    onSelectFor: (entry: FilterEntry<T>) => (e: Event) => Promise<void>
  ) {
    const editing = this.active ? this.#entry : undefined;

    return entries.map((entry, idx) => {
      const props: ExpressionChipProps<T> = {
        entry,
        selected: entry === editing,
        onRemove: this.#chipRemoveFor(entry),
        onSelect: onSelectFor(entry),
      };

      return html`${this.renderCriteriaButton(entry, idx)}${this.renderExpressionChip(props)}`;
    });
  }

  protected renderActiveChips() {
    const entries = this.state.model.entries(this.column.field);
    return this.#renderChips(entries, (entry) => this.#chipSelectFor(entry));
  }

  protected renderFilterActions() {
    return html`
      <igc-button
        id="reset"
        variant="flat"
        @click=${this.#handleResetClick}
      >
        ${prefixedIcon('refresh')} Reset
      </igc-button>
      <igc-button
        id="close"
        variant="flat"
        @click=${() => {
          this.active = false;
        }}
      >
        ${prefixedIcon('close')} Close
      </igc-button>
    `;
  }

  protected renderDropdown() {
    return html`<igc-dropdown
      flip
      same-width
      @igcChange=${this.#handleConditionChanged}
    >
      ${Object.entries(getFilterOperandsFor(this.column)).map(
        ([key, operand]) => html`
          <igc-dropdown-item
            .value=${key}
            ?selected=${this.condition.name === key}
          >
            ${prefixedIcon(key)}${operand?.label ?? key}
          </igc-dropdown-item>
        `
      )}
    </igc-dropdown>`;
  }

  protected renderDropdownTarget() {
    const condition = this.condition.label ?? this.condition.name;

    return html`<igc-icon
      id="condition"
      slot="prefix"
      collection="internal"
      role="button"
      tabindex="0"
      aria-haspopup="listbox"
      aria-label=${`Filter condition: ${condition}`}
      .name=${this.condition.name}
      @click=${this.#openDropdownList}
      @keydown=${this.#handleConditionKeydown}
    >
    </igc-icon>`;
  }

  protected renderInputArea() {
    // `igc-input` names its inner control from a slotted label or the placeholder
    // only, so the placeholder carries the column name.
    return html`
      <igc-input
        outlined
        value=${ifDefined(this.expression.searchTerm)}
        placeholder=${`Filter ${this.#nameFor(this.column.field)}`}
        ?readonly=${this.condition.unary}
        @igcInput=${this.#handleInput}
        @keydown=${this.#handleKeydown}
      >
        ${this.renderDropdownTarget()}
      </igc-input>
      ${this.renderDropdown()}
    `;
  }

  protected renderActiveState() {
    return html`
      <div
        part="active-state"
        role="gridcell"
      >
        <div part="filter-row-input">${this.renderInputArea()}</div>
        <div part="filter-row-filters">${this.renderActiveChips()}</div>
        <div part="filter-row-actions">${this.renderFilterActions()}</div>
      </div>
    `;
  }

  protected renderInactiveChips(column: ColumnConfiguration<T>, entries: FilterEntry<T>[]) {
    return this.#renderChips(entries, (entry) => async (e: Event) => {
      e.stopPropagation();
      this.column = column;
      this.#editEntry(entry);
      this.#show();
    });
  }

  protected renderFilterState(column: ColumnConfiguration<T>) {
    const entries = this.state.model.entries(column.field);

    // Short lists render inline. Longer ones collapse into one counted chip.
    if (entries.length > 0 && entries.length < MAX_PREVIEW_CHIPS) {
      return this.renderInactiveChips(column, entries);
    }

    const open = () => {
      this.column = column;
      this.#setDefaultExpression();
      this.#show();
    };

    const count = entries.length > 0 ? html`<span slot="suffix">${entries.length}</span>` : nothing;

    return html`<igc-chip
      data-column=${column.field}
      aria-label=${`Filter ${this.#nameFor(column.field)}`}
      @click=${open}
      >${prefixedIcon('filter')}Filter${count}</igc-chip
    >`;
  }

  protected renderInactiveState() {
    return visibleColumns(this.state.columns).map(
      (column, index) => html`
        <div
          part="filter-row-preview"
          role="gridcell"
          aria-colindex=${index + 1}
        >
          ${column.filterable ? this.renderFilterState(column) : nothing}
        </div>
      `
    );
  }

  protected override render() {
    return this.active ? this.renderActiveState() : this.renderInactiveState();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    [IgcFilterRow.tagName]: IgcFilterRow<object>;
  }
}
