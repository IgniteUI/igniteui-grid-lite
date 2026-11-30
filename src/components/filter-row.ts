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
import type { FilterEventType } from '../controllers/filter.js';
import type { FilterEntry } from '../controllers/model.js';
import type { StateController } from '../controllers/state.js';
import { addA11y, FILTER_ROW_INDEX } from '../internal/a11y.js';
import { DEFAULT_COLUMN_CONFIG } from '../internal/constants.js';
import { GRID_STATE_CONTEXT } from '../internal/context.js';
import { registerComponent } from '../internal/register.js';
import { GRID_FILTER_ROW_TAG } from '../internal/tags.js';
import type { ColumnConfiguration, Keys } from '../internal/types.js';
import { getFilterOperandsFor, resolveCondition, visibleColumns } from '../internal/utils.js';
import { watch } from '../internal/watch.js';
import type {
  BaseFilterExpression,
  FilterExpression,
  FilterOperation,
} from '../operations/filter/types.js';
import { styles } from '../styles/filter-row/filter-row.css.js';
import { all } from '../styles/themes/filtering-row-themes.js';

/** Expression count at which the preview collapses into one counted chip. */
const MAX_PREVIEW_CHIPS = 3;

/** Filter row accessible name. */
const FILTER_ROW_LABEL = 'Column filters';

/** A resolved entry: the filter row shows only these. */
type ShownEntry<T> = Required<FilterEntry<T>>;

/** A draft commit adds or modifies. Removal has its own path. */
type DraftCommit = Exclude<FilterEventType, 'remove'>;

type ExpressionChipProps<T> = {
  entry: ShownEntry<T>;
  selected: boolean;
  onRemove: (e: Event) => Promise<void>;
  onSelect: (e: Event) => Promise<void>;
};

function isShown<T>(entry: FilterEntry<T>): entry is ShownEntry<T> {
  return entry.resolved !== undefined;
}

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

  /** Drafts hold the operation. Commits store its name. */
  protected get condition() {
    return this.expression.condition as FilterOperation<T>;
  }

  /** Draft to the entry it edits. An unlinked draft adds. */
  #links = new WeakMap<FilterExpression<T>, FilterEntry<T>>();

  /** The linked entry, while still stored. */
  get #entry(): FilterEntry<T> | undefined {
    const entry = this.#links.get(this.expression);

    if (!entry) {
      return undefined;
    }

    return this.state.model.has(entry) ? entry : undefined;
  }

  @property({ attribute: false })
  public active = false;

  /** The column whose editor is open, if any. */
  public get editorColumn(): Keys<T> | undefined {
    return this.active ? this.column.field : undefined;
  }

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

  protected override willUpdate(): void {
    // The open column was hidden, removed or made non-filterable.
    if (this.active && !this.#canFilter(this.column.field)) {
      this.active = false;
    }
  }

  #canFilter(field: Keys<T>): boolean {
    return visibleColumns(this.state.columns).some(
      (column) => column.field === field && column.filterable
    );
  }

  protected override update(props: PropertyValues<this>): void {
    if (props.has('adoptRootStyles')) {
      this._adoptedStylesController.shouldAdoptStyles(this._shouldAdoptStyles);
    }

    if (this.hasUpdated && (props.has('active') || props.has('column'))) {
      this.filterController.editorChanged();
    }

    super.update(props);
  }

  #setDefaultExpression() {
    this.expression = this.filterController.getDefaultExpression(this.column);
  }

  /** Edits `entry` through a draft that holds its operation. */
  #editEntry(entry: ShownEntry<T>) {
    const draft = { ...entry.expression, condition: entry.resolved.condition };
    this.#link(draft as FilterExpression<T>, entry);
  }

  #link(draft: FilterExpression<T>, entry?: FilterEntry<T>) {
    if (entry) {
      this.#links.set(draft, entry);
    }

    this.expression = draft;
  }

  /** Commits the draft with `change`, storing the condition by name. */
  #commit(change: Partial<BaseFilterExpression<T>>, type: DraftCommit) {
    const draft = { ...this.expression, ...change } as FilterExpression<T>;
    const { name } = draft.condition as FilterOperation<T>;
    const candidate = { ...draft, condition: name } as FilterExpression<T>;
    const editing = this.#entry;
    const entry = this.filterController.filterWithEvent(candidate, type, editing);

    // Canceled: the draft keeps the edit, so the next commit includes it.
    if (!entry) {
      this.#link(draft, editing);
      return;
    }

    // The draft follows the stored entry. An unresolved one keeps the draft's edits.
    if (isShown(entry)) {
      this.#editEntry(entry);
    } else {
      this.#link(draft, entry);
    }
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

    const condition = resolveCondition(this.column, event.detail.value);

    // The dropdown lists the column's operands, so this holds. Guard the type anyway.
    if (!condition) {
      return;
    }

    if (this.input.value || condition.unary) {
      this.#commit({ condition }, this.#entry ? 'modify' : 'add');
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
      this.#commit({ searchTerm: value as any }, entry ? 'modify' : 'add');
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

  /** Unresolved entries stay hidden. */
  #shown(key: Keys<T>): ShownEntry<T>[] {
    return this.state.model.entries(key).filter(isShown);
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
  }

  #chipCriteriaFor(entry: ShownEntry<T>) {
    return async (e: Event) => {
      e.stopPropagation();

      const criteria = entry.resolved.criteria === 'and' ? 'or' : 'and';
      const editing = this.#entry === entry;
      const committed = this.filterController.filterWithEvent(
        { ...entry.expression, criteria } as FilterExpression<T>,
        'modify',
        entry
      );

      // The draft follows its entry, so its next commit keeps the toggle.
      if (editing && committed && isShown(committed)) {
        this.#editEntry(committed);
      }

      this.requestUpdate();
    };
  }

  #chipSelectFor(entry: ShownEntry<T>) {
    return async (e: Event) => {
      e.stopPropagation();
      this.#editEntry(entry);
      await this.#selectInput();
    };
  }

  #chipRemoveFor(entry: ShownEntry<T>) {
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

  protected renderCriteriaButton(entry: ShownEntry<T>, index: number) {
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

  /** Chip list for a column's filter state. `onSelectFor` builds each chip's select action. */
  #renderChips(
    entries: ShownEntry<T>[],
    onSelectFor: (entry: ShownEntry<T>) => (e: Event) => Promise<void>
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
    const entries = this.#shown(this.column.field);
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

  protected renderInactiveChips(column: ColumnConfiguration<T>, entries: ShownEntry<T>[]) {
    return this.#renderChips(entries, (entry) => async (e: Event) => {
      e.stopPropagation();
      this.column = column;
      this.#editEntry(entry);
      this.#show();
    });
  }

  protected renderFilterState(column: ColumnConfiguration<T>) {
    const entries = this.#shown(column.field);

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
