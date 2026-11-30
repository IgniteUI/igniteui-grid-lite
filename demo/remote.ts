import './shared/setup.js';
import { html, render } from 'lit';
import type {
  ColumnConfiguration,
  DataPipelineConfiguration,
  DataPipelineHook,
} from '../src/index.js';
import { FakeServer } from './fake-server.js';
import { interactive, renderColumn } from './shared/columns.js';
import { createUsers, type User } from './shared/data.js';

/**
 * Pipeline hooks against a fake server. Each control maps to a rule in
 * `src/controllers/pipeline.spec.md`:
 * - hook switches: a hook replaces only its own step.
 * - jitter: responses arrive out of order; the latest run wins.
 * - fail next: a failed run keeps the old view.
 * - refetch: new hooks run only on the next data or query change.
 */

const MAX_LATENCY = 3_000;

const records = createUsers();

const server = new FakeServer(records, (call) => {
  document.querySelector('demo-event-log')?.log(`server.${call.operation}`, call);
});

const FILTER_HOOK: DataPipelineHook<User> = ({ grid }) => server.filter(grid.filterExpressions);
const SORT_HOOK: DataPipelineHook<User> = ({ data, grid }) =>
  server.sort(data, grid.sortingExpressions);

const COLUMNS: ColumnConfiguration<User>[] = [
  { field: 'id', header: 'ID', dataType: 'number' },
  { field: 'name' },
  { field: 'age', dataType: 'number' },
  { field: 'email' },
  { field: 'address.city', header: 'City' },
  { field: 'subscribed', dataType: 'boolean' },
];

const columns = COLUMNS.map(interactive);

let data = records;
let pipeline: DataPipelineConfiguration<User> = { filter: FILTER_HOOK, sort: SORT_HOOK };

function renderControls() {
  return html`
    <div slot="controls">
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
      <igc-switch
        ?checked=${server.jitter}
        @igcChange=${({ detail }: CustomEvent) => {
          server.jitter = detail.checked;
        }}
      >
        Jitter
      </igc-switch>
      <igc-switch
        ?checked=${!!pipeline.filter}
        @igcChange=${({ detail }: CustomEvent) => {
          pipeline = { ...pipeline, filter: detail.checked ? FILTER_HOOK : undefined };
          draw();
        }}
      >
        Filter hook
      </igc-switch>
      <igc-switch
        ?checked=${!!pipeline.sort}
        @igcChange=${({ detail }: CustomEvent) => {
          pipeline = { ...pipeline, sort: detail.checked ? SORT_HOOK : undefined };
          draw();
        }}
      >
        Sort hook
      </igc-switch>
      <igc-button variant="outlined" @click=${() => server.failNext()}>Fail next call</igc-button>
      <igc-button
        variant="outlined"
        title="Assigns a copy of the data, which starts a new run"
        @click=${() => {
          data = [...records];
          draw();
        }}
      >
        Refetch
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
          <igc-grid-lite .data=${data} .dataPipelineConfiguration=${pipeline}>
            ${columns.map(renderColumn)}
          </igc-grid-lite>
          <aside>
            <demo-event-log></demo-event-log>
          </aside>
        </div>
      </demo-shell>
    `,
    document.body
  );
}

draw();
