import './shared/setup.js';
import type { IgcSelectComponent } from 'igniteui-webcomponents';
import { html, render } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import type { ColumnConfiguration, DataType, IgcGridLite, Keys } from '../src/index.js';
import { interactive, NARROW_WIDTH, renderColumn } from './shared/columns.js';
import { createUsers, type User } from './shared/data.js';

/**
 * Every column property, changed live. Reordering moves the column elements
 * (keyed `repeat`) instead of re-assigning their fields.
 */

const data = createUsers();

/** Not in the data: the column renders empty cells. */
const MISSING_FIELD = 'missing' as Keys<User>;

const FIELDS: Keys<User>[] = [
  'id',
  'name',
  'age',
  'subscribed',
  'satisfaction',
  'priority',
  'email',
  'avatar',
  'address.city',
  'address.country',
  MISSING_FIELD,
];

const DATA_TYPES: DataType[] = ['string', 'number', 'boolean'];

const FLAGS = ['hidden', 'resizable', 'sortable', 'filterable'] as const;

interface ColumnState {
  /** The same field may appear twice. */
  id: number;
  config: ColumnConfiguration<User>;
}

let nextId = 0;

function create(config: ColumnConfiguration<User>): ColumnState {
  return { id: nextId++, config: interactive(config) };
}

let columns: ColumnState[] = [
  create({ field: 'id', header: 'ID', dataType: 'number', width: NARROW_WIDTH }),
  create({
    field: 'name',
    headerTemplate: ({ column }) => html`<em>✱ ${column.header ?? column.field}</em>`,
  }),
  create({ field: 'age', dataType: 'number' }),
  create({ field: 'email' }),
  create({ field: 'address.city', header: 'City' }),
  create({ field: 'subscribed', dataType: 'boolean' }),
  create({ field: MISSING_FIELD, header: 'Missing field' }),
];

const AUTO_GRID_ID = 'auto';

let autoGenerate = true;
let autoData = data;

const autoGrid = () => document.getElementById(AUTO_GRID_ID) as IgcGridLite<User>;

/** `autoGenerate` acts on the next data bind: clear the columns, then bind a copy. */
function toggleAuto({ detail }: CustomEvent) {
  autoGenerate = detail.checked;
  autoGrid().columns = [];
  autoData = [...data];
  draw();
}

function patch(id: number, change: Partial<ColumnConfiguration<User>>) {
  columns = columns.map((c) =>
    c.id === id ? { ...c, config: { ...c.config, ...change } as ColumnConfiguration<User> } : c
  );
  draw();
}

function move(index: number, offset: -1 | 1) {
  const target = index + offset;

  if (target < 0 || target >= columns.length) {
    return;
  }

  const next = [...columns];
  [next[index], next[target]] = [next[target], next[index]];
  columns = next;
  draw();
}

function remove(id: number) {
  columns = columns.filter((c) => c.id !== id);
  draw();
}

function add(e: CustomEvent) {
  const select = e.target as IgcSelectComponent;
  columns = [...columns, create({ field: select.value as Keys<User> })];
  select.clearSelection();
  draw();
}

function renderEditor({ id, config }: ColumnState, index: number) {
  return html`
    <fieldset>
      <legend>
        <code>${config.field}</code>
        <igc-button variant="flat" title="Move up" @click=${() => move(index, -1)}>↑</igc-button>
        <igc-button variant="flat" title="Move down" @click=${() => move(index, 1)}>↓</igc-button>
        <igc-button variant="flat" title="Remove" @click=${() => remove(id)}>✕</igc-button>
      </legend>
      <igc-input
        label="header"
        .value=${config.header ?? ''}
        @igcChange=${({ detail }: CustomEvent<string>) => patch(id, { header: detail || undefined })}
      ></igc-input>
      <igc-input
        label="width"
        placeholder="200px, 20%, empty"
        .value=${config.width ?? ''}
        @igcChange=${({ detail }: CustomEvent<string>) => patch(id, { width: detail || undefined })}
      ></igc-input>
      <igc-select
        label="dataType"
        value=${config.dataType ?? 'string'}
        @igcChange=${({ detail }: CustomEvent) => patch(id, { dataType: detail.value })}
      >
        ${DATA_TYPES.map((type) => html`<igc-select-item value=${type}>${type}</igc-select-item>`)}
      </igc-select>
      ${FLAGS.map(
        (flag) => html`
          <igc-switch
            .checked=${config[flag] ?? false}
            @igcChange=${({ detail }: CustomEvent) => patch(id, { [flag]: detail.checked })}
          >
            ${flag}
          </igc-switch>
        `
      )}
    </fieldset>
  `;
}

function renderControls() {
  return html`
    <div slot="controls">
      <igc-select outlined placeholder="Add column" @igcChange=${add}>
        ${FIELDS.map((field) => html`<igc-select-item value=${field}>${field}</igc-select-item>`)}
      </igc-select>
      <igc-switch ?checked=${autoGenerate} @igcChange=${toggleAuto}>
        Second grid: auto-generate
      </igc-switch>
    </div>
  `;
}

function draw() {
  render(
    html`
      <demo-shell>
        ${renderControls()}
        <div class="split">
          <div class="stack">
            <igc-grid-lite .data=${data}>
              ${repeat(
                columns,
                (c) => c.id,
                (c) => renderColumn(c.config)
              )}
            </igc-grid-lite>
            <igc-grid-lite
              id=${AUTO_GRID_ID}
              .autoGenerate=${autoGenerate}
              .data=${autoData}
            ></igc-grid-lite>
          </div>
          <aside class="editors">${repeat(columns, (c) => c.id, renderEditor)}</aside>
        </div>
      </demo-shell>
    `,
    document.body
  );
}

draw();
