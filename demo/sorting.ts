import './shared/setup.js';
import { html, render } from 'lit';
import { guard } from 'lit/directives/guard.js';
import type {
  ColumnConfiguration,
  GridLiteSortingOptions,
  IgcGridLite,
  SortingExpression,
} from '../src/index.js';
import { renderColumn } from './shared/columns.js';
import { byRank, createUsers, type User } from './shared/data.js';

/** UI and API sorting next to the resulting state and events. */

const GRID_ID = 'grid';

const data = createUsers();

type Mode = GridLiteSortingOptions['mode'];

/** Stable objects: a new one per draw would re-assign the property and update the grid. */
const SORT_OPTIONS: Record<Mode, GridLiteSortingOptions> = {
  single: { mode: 'single' },
  multiple: { mode: 'multiple' },
};

const RANK_SORT = { comparer: byRank };

const INITIAL_SORT: SortingExpression<User>[] = [{ key: 'priority', direction: 'descending' }];

/** `grid.sort()` merges into the current state. */
const PRESETS: { label: string; expressions: SortingExpression<User>[] }[] = [
  { label: 'Name ↑', expressions: [{ key: 'name', direction: 'ascending' }] },
  {
    label: 'Name ↑ case-sensitive (expression overrides column)',
    expressions: [{ key: 'name', direction: 'ascending', caseSensitive: true }],
  },
  {
    label: 'Name by length (expression comparer)',
    expressions: [{ key: 'name', direction: 'ascending', comparer: (a, b) => a.length - b.length }],
  },
  {
    label: 'Priority ↓, age ↑',
    expressions: [
      { key: 'priority', direction: 'descending' },
      { key: 'age', direction: 'ascending' },
    ],
  },
];

let mode: Mode = 'multiple';
let nameCaseSensitive = false;

const grid = () => document.getElementById(GRID_ID) as IgcGridLite<User>;

function columns(): ColumnConfiguration<User>[] {
  return [
    { field: 'id', header: 'ID', dataType: 'number', sortable: true },
    { field: 'name', sortable: true, sortingCaseSensitive: nameCaseSensitive },
    { field: 'age', dataType: 'number', sortable: true },
    { field: 'priority', sortable: true, sortConfiguration: RANK_SORT },
    { field: 'address.city', header: 'City', sortable: true },
    { field: 'subscribed', dataType: 'boolean', sortable: true },
  ];
}

/** API calls fire no events: redraw the state view here. */
function call(action: (grid: IgcGridLite<User>) => void) {
  action(grid());
  draw();
}

function renderControls() {
  return html`
    <div slot="controls">
      <igc-select
        outlined
        label="Mode"
        value=${mode}
        @igcChange=${({ detail }: CustomEvent) => {
          mode = detail.value;
          draw();
        }}
      >
        <igc-select-item value="single">single</igc-select-item>
        <igc-select-item value="multiple">multiple</igc-select-item>
      </igc-select>
      <igc-switch
        ?checked=${nameCaseSensitive}
        @igcChange=${({ detail }: CustomEvent) => {
          nameCaseSensitive = detail.checked;
          draw();
        }}
      >
        Name column case-sensitive
      </igc-switch>
      ${PRESETS.map(
        ({ label, expressions }) => html`
          <igc-button variant="outlined" @click=${() => call((g) => g.sort(expressions))}>
            ${label}
          </igc-button>
        `
      )}
      <igc-button variant="flat" @click=${() => call((g) => g.clearSort('name'))}>
        clearSort('name')
      </igc-button>
      <igc-button variant="flat" @click=${() => call((g) => g.clearSort())}>clearSort()</igc-button>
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
            .sortingOptions=${SORT_OPTIONS[mode]}
            .sortingExpressions=${guard([], () => INITIAL_SORT)}
            @sorted=${draw}
          >
            ${columns().map(renderColumn)}
          </igc-grid-lite>
          <aside>
            <demo-json-view
              label="sortingExpressions"
              .value=${grid()?.sortingExpressions}
            ></demo-json-view>
            <demo-event-log></demo-event-log>
          </aside>
        </div>
      </demo-shell>
    `,
    document.body
  );
}

draw();

// The state view reads the grid, which exists after the first draw.
draw();
