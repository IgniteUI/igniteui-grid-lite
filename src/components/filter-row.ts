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
import type { EditorSession, FilterEditorState, ShownEntry } from '../controllers/filter-editor.js';
import { addA11y, FILTER_ROW_INDEX } from '../internal/a11y.js';
import { registerComponent } from '../internal/register.js';
import { GRID_FILTER_ROW_TAG } from '../internal/tags.js';
import type { ColumnConfiguration, Keys } from '../internal/types.js';
import { getFilterOperandsFor, visibleColumns } from '../internal/utils.js';
import type { FilterOperation } from '../operations/filter/types.js';
import { styles } from '../styles/filter-row/filter-row.css.js';
import { all } from '../styles/themes/filtering-row-themes.js';

/** Expression count at which the preview collapses into one counted chip. */
const MAX_PREVIEW_CHIPS = 3;

/** Filter row accessible name. */
const FILTER_ROW_LABEL = 'Column filters';

type ExpressionChipProps<T> = {
  entry: ShownEntry<T>;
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

/** Drafts hold the operation. Commits store its name. */
function conditionOf<T extends object>(open: EditorSession<T>): FilterOperation<T> {
  return open.draft.condition as FilterOperation<T>;
}

/** Renders the filter editor's state and sends its actions. See `filter-editor.spec.md`. */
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

  /** Set by the grid. A new object only when something the row shows changed. */
  @property({ attribute: false })
  public state!: FilterEditorState<T>;

  /** Selects the input on the next update: the editor opened or took a chip. */
  #selectPending = false;

  @query(IgcInputComponent.tagName)
  public input!: IgcInputComponent;

  @query('#condition')
  public conditionElement!: IgcIconComponent;

  @query(IgcDropdownComponent.tagName)
  public dropdown!: IgcDropdownComponent;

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
    return this.adoptRootStyles && this.state?.open?.column.headerTemplate != null;
  }

  private _handleThemeChange() {
    this._adoptedStylesController.invalidateCache(this.ownerDocument);
    this._adoptedStylesController.shouldAdoptStyles(this._shouldAdoptStyles);
  }

  protected override update(props: PropertyValues<this>): void {
    if (props.has('adoptRootStyles')) {
      this._adoptedStylesController.shouldAdoptStyles(this._shouldAdoptStyles);
    }

    this.style.display = this.state.open ? 'flex' : '';
    super.update(props);
  }

  protected override updated(): void {
    if (!this.#selectPending) {
      return;
    }

    this.#selectPending = false;
    this.#selectInput();
  }

  /** After the input's own render: it is new when the editor just opened. */
  async #selectInput() {
    await this.input?.updateComplete;
    this.input?.select();
  }

  /** The row renders once the grid passes the new state. */
  #selectAfter(action: () => void) {
    this.#selectPending = true;
    action();
  }

  #handleConditionChanged(event: CustomEvent<IgcDropdownItemComponent>) {
    event.stopPropagation();
    this.state.actions.condition(event.detail.value);
  }

  #handleInput(event: CustomEvent<string>) {
    event.stopPropagation();
    this.state.actions.input(event.detail);
  }

  #handleKeydown(event: KeyboardEvent) {
    event.stopPropagation();

    switch (event.key) {
      case 'Enter':
        this.input.value = '';
        this.state.actions.next();
        return;
      case 'Escape':
        this.state.actions.close();
        return;
    }
  }

  #handleResetClick() {
    this.state.actions.removeAll();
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
    return this.state.entries.get(key) ?? [];
  }

  /** Header text of a column. Names the filter controls that act on it. */
  #nameFor(field: Keys<T>): string {
    const column = this.state.columns.find((each) => each.field === field);
    return String(column?.header ?? field);
  }

  #chipCriteriaFor(entry: ShownEntry<T>) {
    return async (e: Event) => {
      e.stopPropagation();
      this.state.actions.toggleCriteria(entry);
    };
  }

  #chipSelectFor(entry: ShownEntry<T>) {
    return async (e: Event) => {
      e.stopPropagation();
      this.#selectAfter(() => this.state.actions.edit(entry));
    };
  }

  #chipRemoveFor(entry: ShownEntry<T>) {
    return async (e: Event) => {
      e.stopPropagation();

      const editing = this.state.open?.entry === entry;
      this.state.actions.remove(entry);

      if (editing) {
        this.input.focus();
      }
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
    const editing = this.state.open?.entry;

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

  protected renderActiveChips(open: EditorSession<T>) {
    const entries = this.#shown(open.column.field);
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
        @click=${() => this.state.actions.close()}
      >
        ${prefixedIcon('close')} Close
      </igc-button>
    `;
  }

  protected renderDropdown(open: EditorSession<T>) {
    return html`<igc-dropdown
      flip
      same-width
      @igcChange=${this.#handleConditionChanged}
    >
      ${Object.entries(getFilterOperandsFor(open.column)).map(
        ([key, operand]) => html`
          <igc-dropdown-item
            .value=${key}
            ?selected=${conditionOf(open).name === key}
          >
            ${prefixedIcon(key)}${operand?.label ?? key}
          </igc-dropdown-item>
        `
      )}
    </igc-dropdown>`;
  }

  protected renderDropdownTarget(open: EditorSession<T>) {
    const condition = conditionOf(open);
    const label = condition.label ?? condition.name;

    return html`<igc-icon
      id="condition"
      slot="prefix"
      collection="internal"
      role="button"
      tabindex="0"
      aria-haspopup="listbox"
      aria-label=${`Filter condition: ${label}`}
      .name=${condition.name}
      @click=${this.#openDropdownList}
      @keydown=${this.#handleConditionKeydown}
    >
    </igc-icon>`;
  }

  protected renderInputArea(open: EditorSession<T>) {
    // `igc-input` names its inner control from a slotted label or the placeholder
    // only, so the placeholder carries the column name.
    return html`
      <igc-input
        outlined
        value=${ifDefined(open.draft.searchTerm)}
        placeholder=${`Filter ${this.#nameFor(open.column.field)}`}
        ?readonly=${conditionOf(open).unary}
        @igcInput=${this.#handleInput}
        @keydown=${this.#handleKeydown}
      >
        ${this.renderDropdownTarget(open)}
      </igc-input>
      ${this.renderDropdown(open)}
    `;
  }

  protected renderActiveState(open: EditorSession<T>) {
    return html`
      <div
        part="active-state"
        role="gridcell"
      >
        <div part="filter-row-input">${this.renderInputArea(open)}</div>
        <div part="filter-row-filters">${this.renderActiveChips(open)}</div>
        <div part="filter-row-actions">${this.renderFilterActions()}</div>
      </div>
    `;
  }

  protected renderInactiveChips(column: ColumnConfiguration<T>, entries: ShownEntry<T>[]) {
    return this.#renderChips(entries, (entry) => async (e: Event) => {
      e.stopPropagation();
      this.#selectAfter(() => this.state.actions.open(column.field, entry));
    });
  }

  protected renderFilterState(column: ColumnConfiguration<T>) {
    const entries = this.#shown(column.field);

    // Short lists render inline. Longer ones collapse into one counted chip.
    if (entries.length > 0 && entries.length < MAX_PREVIEW_CHIPS) {
      return this.renderInactiveChips(column, entries);
    }

    const open = () => {
      this.#selectAfter(() => this.state.actions.open(column.field));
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
    const { open } = this.state;
    return open ? this.renderActiveState(open) : this.renderInactiveState();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    [IgcFilterRow.tagName]: IgcFilterRow<object>;
  }
}
