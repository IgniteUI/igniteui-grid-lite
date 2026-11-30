import './shared/setup.js';
import { html, render } from 'lit';
import { guard } from 'lit/directives/guard.js';
import type {
  ColumnConfiguration,
  FilterExpression,
  FilterOperation,
  IgcGridLite,
} from '../src/index.js';
import { renderColumn } from './shared/columns.js';
import { createUsers, type User } from './shared/data.js';

/** UI and API filtering next to the resulting state and events. */

const GRID_ID = 'grid';

const data = createUsers();

/** No built-in operand does this. */
const isEven = (value: number) => value % 2 === 0;

const EVEN: FilterOperation<number> = { name: 'even', label: 'Even', unary: true, logic: isEven };

const INITIAL_FILTER: FilterExpression<User>[] = [{ key: 'email', condition: 'notEmpty' }];

/** `grid.filter()` appends to the current state. */
const PRESETS: { label: string; expressions: FilterExpression<User>[] }[] = [
  {
    label: 'Name contains "ali"',
    expressions: [{ key: 'name', condition: 'contains', searchTerm: 'ali' }],
  },
  {
    label: 'Name starts with "B"',
    expressions: [{ key: 'name', condition: 'startsWith', searchTerm: 'B' }],
  },
  { label: 'Age > 50', expressions: [{ key: 'age', condition: 'greaterThan', searchTerm: 50 }] },
  { label: 'Age empty', expressions: [{ key: 'age', condition: 'empty' }] },
  { label: 'Email not empty', expressions: [{ key: 'email', condition: 'notEmpty' }] },
  { label: 'Subscribed', expressions: [{ key: 'subscribed', condition: 'true' }] },
  {
    label: 'City Paris or London',
    expressions: [
      { key: 'address.city', condition: 'equals', searchTerm: 'Paris', criteria: 'or' },
      { key: 'address.city', condition: 'equals', searchTerm: 'London', criteria: 'or' },
    ],
  },
  {
    label: 'Age > 30 and subscribed',
    expressions: [
      { key: 'age', condition: 'greaterThan', searchTerm: 30 },
      { key: 'subscribed', condition: 'true' },
    ],
  },
  { label: 'Even ID (custom)', expressions: [{ key: 'id', condition: EVEN }] },
];

let nameCaseSensitive = false;

const grid = () => document.getElementById(GRID_ID) as IgcGridLite<User>;

function columns(): ColumnConfiguration<User>[] {
  return [
    { field: 'id', header: 'ID', dataType: 'number', filterable: true },
    { field: 'name', filterable: true, filteringCaseSensitive: nameCaseSensitive },
    { field: 'age', dataType: 'number', filterable: true },
    { field: 'email', filterable: true },
    { field: 'subscribed', dataType: 'boolean', filterable: true },
    { field: 'address.city', header: 'City', filterable: true },
    { field: 'address.country', header: 'Country', filterable: true },
  ];
}

/** Draws now, and again a frame later, once the grid has its new view and `totalItems`. */
async function refresh() {
  draw();
  await new Promise(requestAnimationFrame);
  draw();
}

/** API calls fire no events: refresh the state view here. */
function call(action: (grid: IgcGridLite<User>) => void) {
  action(grid());
  refresh();
}

function renderControls() {
  return html`
    <div slot="controls">
      <igc-switch
        ?checked=${nameCaseSensitive}
        @igcChange=${({ detail }: CustomEvent) => {
          nameCaseSensitive = detail.checked;
          refresh();
        }}
      >
        Name column case-sensitive
      </igc-switch>
      ${PRESETS.map(
        ({ label, expressions }) => html`
          <igc-button variant="outlined" @click=${() => call((g) => g.filter(expressions))}>
            ${label}
          </igc-button>
        `
      )}
      <igc-button variant="flat" @click=${() => call((g) => g.clearFilter('name'))}>
        clearFilter('name')
      </igc-button>
      <igc-button variant="flat" @click=${() => call((g) => g.clearFilter())}>
        clearFilter()
      </igc-button>
    </div>
  `;
}

function draw() {
  render(
    html`
      <demo-shell>
        ${renderControls()}
        <div class="split">
          <igc-grid-lite
            id=${GRID_ID}
            .data=${data}
            .filterExpressions=${guard([], () => INITIAL_FILTER)}
            @filtered=${draw}
          >
            ${columns().map(renderColumn)}
          </igc-grid-lite>
          <aside>
            <demo-json-view
              label="filterExpressions"
              .value=${grid()?.filterExpressions}
            ></demo-json-view>
            <demo-json-view label="totalItems" .value=${grid()?.totalItems}></demo-json-view>
            <demo-event-log></demo-event-log>
          </aside>
        </div>
      </demo-shell>
    `,
    document.body
  );
}

refresh();
