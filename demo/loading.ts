import './shared/setup.js';
import { html, nothing, render } from 'lit';
import type {
  ColumnConfiguration,
  DataPipelineConfiguration,
  DataPipelineHook,
} from '../src/index.js';
import { FakeServer } from './fake-server.js';
import { interactive, NARROW_WIDTH, renderColumn } from './shared/columns.js';
import { createUsers, type User } from './shared/data.js';

/** `loading` set by hand, and remote hooks showing it after a moment. Sort or filter with the hooks on. */

const MAX_LATENCY = 3_000;

/** How long "Fetch data" pretends to wait. */
const FETCH_MS = 2_000;

const records = createUsers();

const server = new FakeServer(records, () => {});

const FILTER_HOOK: DataPipelineHook<User> = ({ grid }) => server.filter(grid.filterExpressions);
const SORT_HOOK: DataPipelineHook<User> = ({ data, grid }) =>
  server.sort(data, grid.sortingExpressions);

const PIPELINE: DataPipelineConfiguration<User> = { filter: FILTER_HOOK, sort: SORT_HOOK };

const COLUMNS: ColumnConfiguration<User>[] = [
  { field: 'id', header: 'ID', dataType: 'number', width: NARROW_WIDTH },
  { field: 'name' },
  { field: 'age', dataType: 'number' },
  { field: 'address.city', header: 'City' },
];

const columns = COLUMNS.map(interactive);

let data: User[] = [];

/** The switch states. */
const on = { loading: false, remote: true, custom: false };

type Switch = keyof typeof on;

function fetchData() {
  data = [];
  on.loading = true;
  draw();

  setTimeout(() => {
    data = records;
    on.loading = false;
    draw();
  }, FETCH_MS);
}

function renderSwitch(key: Switch, label: string) {
  return html`
    <igc-switch
      ?checked=${on[key]}
      @igcChange=${({ detail }: CustomEvent) => {
        on[key] = detail.checked;
        draw();
      }}
    >
      ${label}
    </igc-switch>
  `;
}

function renderControls() {
  return html`
    <div slot="controls">
      <igc-button variant="outlined" @click=${fetchData}>Fetch data (${FETCH_MS} ms)</igc-button>
      ${renderSwitch('loading', 'loading')} ${renderSwitch('remote', 'Remote hooks')}
      <igc-slider
        min="0"
        max=${MAX_LATENCY}
        step="100"
        .value=${server.latency}
        @igcChange=${({ detail }: CustomEvent<number>) => {
          server.latency = detail;
          draw();
        }}
      ></igc-slider>
      <span>Latency ${server.latency} ms</span>
      ${renderSwitch('custom', 'Slotted content')}
    </div>
  `;
}

function draw() {
  render(
    html`
      <demo-shell>
        ${renderControls()}
        <igc-grid-lite
          .data=${data}
          ?loading=${on.loading}
          .dataPipelineConfiguration=${on.remote ? PIPELINE : undefined}
        >
          ${columns.map(renderColumn)}
          ${on.custom ? html`<strong slot="loading">Loading users…</strong>` : nothing}
        </igc-grid-lite>
      </demo-shell>
    `,
    document.body
  );
}

draw();
