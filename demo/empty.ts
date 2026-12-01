import './shared/setup.js';
import { html, nothing, render } from 'lit';
import type { ColumnConfiguration, FilterExpression, IgcGridLite } from '../src/index.js';
import { interactive, NARROW_WIDTH, renderColumn } from './shared/columns.js';
import { createUsers, type User } from './shared/data.js';

/** `empty` and `no-matches`: built-in text or slotted content, styled through states and the part. */

const GRID_ID = 'grid';

const users = createUsers();

const NO_MATCH: FilterExpression<User> = { key: 'name', condition: 'contains', searchTerm: 'zzz' };

const COLUMNS: ColumnConfiguration<User>[] = [
  { field: 'id', header: 'ID', dataType: 'number', width: NARROW_WIDTH },
  { field: 'name' },
  { field: 'age', dataType: 'number' },
  { field: 'address.city', header: 'City' },
].map((column) => interactive(column as ColumnConfiguration<User>));

let data: User[] = [];
let custom = true;

const grid = () => document.getElementById(GRID_ID) as IgcGridLite<User>;

function load(next: User[]) {
  data = next;
  draw();
}

function renderSlots() {
  if (!custom) {
    return nothing;
  }

  return html`
    <div slot="empty">
      No users yet.
      <igc-button variant="flat" @click=${() => load(users)}>Load users</igc-button>
    </div>
    <div slot="no-matches">
      No users match the filters.
      <igc-button variant="flat" @click=${() => grid().clearFilter()}>Clear filters</igc-button>
    </div>
  `;
}

function renderControls() {
  return html`
    <div slot="controls">
      <igc-button variant="outlined" @click=${() => load(users)}>Load users</igc-button>
      <igc-button variant="outlined" @click=${() => load([])}>No data</igc-button>
      <igc-button variant="outlined" @click=${() => grid().filter(NO_MATCH)}>
        Filter: no matches
      </igc-button>
      <igc-button variant="flat" @click=${() => grid().clearFilter()}>clearFilter()</igc-button>
      <igc-switch
        ?checked=${custom}
        @igcChange=${({ detail }: CustomEvent) => {
          custom = detail.checked;
          draw();
        }}
      >
        Slotted content (off: built-in text)
      </igc-switch>
    </div>
  `;
}

function draw() {
  render(
    html`
      <demo-shell>
        ${renderControls()}
        <igc-grid-lite id=${GRID_ID} .data=${data}>
          ${COLUMNS.map(renderColumn)} ${renderSlots()}
        </igc-grid-lite>
      </demo-shell>
    `,
    document.body
  );
}

draw();
