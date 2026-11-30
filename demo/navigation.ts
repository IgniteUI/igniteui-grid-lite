import './shared/setup.js';
import { html, render } from 'lit';
import type { ColumnConfiguration, IgcGridLite, Keys } from '../src/index.js';
import { NARROW_WIDTH, renderColumn } from './shared/columns.js';
import { createUsers, PRIORITIES, type User } from './shared/data.js';

/** Keyboard navigation and `navigateTo`. Templated inputs test focus only; they don't save. */

const GRID_ID = 'grid';

const data = createUsers(10_000);

/** `navigateTo` without a column scrolls only the row. */
const NO_COLUMN = 'none';

const HIDDEN_FIELD: Keys<User> = 'email';

const KEYS = [
  ['↑ ↓', 'previous / next row'],
  ['← →', 'previous / next column'],
  ['Home End', 'first / last row'],
  ['Click', 'activates; focusable content keeps focus'],
];

const COLUMNS: ColumnConfiguration<User>[] = [
  { field: 'id', header: 'ID', dataType: 'number', width: NARROW_WIDTH },
  {
    field: 'name',
    cellTemplate: ({ value }) => html`<igc-input .value=${value} aria-label="Name"></igc-input>`,
  },
  {
    field: 'priority',
    cellTemplate: ({ value }) => html`
      <igc-select .value=${value} aria-label="Priority">
        ${PRIORITIES.map((p) => html`<igc-select-item value=${p}>${p}</igc-select-item>`)}
      </igc-select>
    `,
  },
  { field: 'age', dataType: 'number' },
  { field: HIDDEN_FIELD, hidden: true },
  {
    field: 'subscribed',
    dataType: 'boolean',
    cellTemplate: ({ value }) =>
      html`<igc-checkbox ?checked=${value} aria-label="Subscribed"></igc-checkbox>`,
  },
  { field: 'address.city', header: 'City' },
  { field: 'address.country', header: 'Country' },
];

const LAST_ROW = data.length - 1;

let row = 5_000;
let column: Keys<User> | typeof NO_COLUMN = 'age';
let activate = true;

const grid = () => document.getElementById(GRID_ID) as IgcGridLite<User>;

function go() {
  grid().navigateTo(row, { column: column === NO_COLUMN ? undefined : column, activate });
}

function renderControls() {
  return html`
    <div slot="controls">
      <igc-input
        type="number"
        label="Row"
        min="0"
        max=${LAST_ROW}
        .value=${String(row)}
        @igcChange=${({ detail }: CustomEvent<string>) => {
          row = Number(detail);
        }}
      ></igc-input>
      <igc-select
        outlined
        label="Column"
        value=${column}
        @igcChange=${({ detail }: CustomEvent) => {
          column = detail.value;
        }}
      >
        <igc-select-item value=${NO_COLUMN}>(none)</igc-select-item>
        ${COLUMNS.map(
          ({ field, hidden }) => html`
            <igc-select-item value=${field}>${field}${hidden ? ' (hidden)' : ''}</igc-select-item>
          `
        )}
      </igc-select>
      <igc-switch
        ?checked=${activate}
        @igcChange=${({ detail }: CustomEvent) => {
          activate = detail.checked;
        }}
      >
        Activate
      </igc-switch>
      <igc-button @click=${go}>navigateTo</igc-button>
      <igc-button
        variant="outlined"
        @click=${() => grid().navigateTo(LAST_ROW, { column: 'name', activate: true })}
      >
        Last row
      </igc-button>
      <igc-button
        variant="outlined"
        @click=${() => grid().navigateTo(row, { column: HIDDEN_FIELD, activate: true })}
      >
        Hidden column
      </igc-button>
    </div>
  `;
}

render(
  html`
    <demo-shell>
      ${renderControls()}
      <div class="split">
        <igc-grid-lite id=${GRID_ID} .data=${data}>${COLUMNS.map(renderColumn)}</igc-grid-lite>
        <aside>
          <dl>
            ${KEYS.map(([key, action]) => html`<dt><kbd>${key}</kbd></dt><dd>${action}</dd>`)}
          </dl>
        </aside>
      </div>
    </demo-shell>
  `,
  document.body
);
