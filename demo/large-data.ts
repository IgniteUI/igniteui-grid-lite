import './shared/setup.js';
import { html, render } from 'lit';
import type { ColumnConfiguration } from '../src/index.js';
import { renderColumn } from './shared/columns.js';
import { createWideRows, isNumberField, type WideRow, wideFields } from './shared/data.js';

/** Virtualization under load. Plain cells, so the timings measure the grid, not templates. */

const ROW_COUNTS = [1_000, 10_000, 100_000, 1_000_000];
const COLUMN_COUNTS = [10, 50];

type Timing = 'generate' | 'render' | 'sort' | 'filter';

let rowCount = 100_000;
let columnCount = 10;
let data: WideRow[] = [];
let columns: ColumnConfiguration<WideRow>[] = [];
let timings: Partial<Record<Timing, number>> = {};
let status = '';

/** When the pending `sorting` or `filtering` started. */
let operationStart = 0;

const grid = () => document.querySelector('igc-grid-lite')!;

/** After the next paint, so the status shows before generation blocks the page. */
function nextPaint() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

function record(timing: Timing, start: number) {
  timings = { ...timings, [timing]: Math.round(performance.now() - start) };
}

async function load() {
  // Drops the old rows first: holding both would double the peak memory.
  data = [];
  status = `Generating ${rowCount.toLocaleString()} rows…`;
  draw();
  await nextPaint();

  let start = performance.now();
  data = createWideRows(rowCount, columnCount);
  columns = wideFields(columnCount).map((field) => ({
    field,
    dataType: isNumberField(field) ? 'number' : 'string',
    width: '8rem',
    sortable: true,
    filterable: true,
  }));
  record('generate', start);

  start = performance.now();
  status = '';
  draw();
  await grid().updateComplete;
  record('render', start);
  draw();
}

function finish(timing: Timing) {
  record(timing, operationStart);
  draw();
}

function renderCountSelect(
  label: string,
  counts: number[],
  value: number,
  set: (n: number) => void
) {
  return html`
    <igc-select
      outlined
      label=${label}
      value=${value}
      @igcChange=${({ detail }: CustomEvent) => {
        set(Number(detail.value));
        load();
      }}
    >
      ${counts.map((n) => html`<igc-select-item value=${n}>${n.toLocaleString()}</igc-select-item>`)}
    </igc-select>
  `;
}

function draw() {
  render(
    html`
      <demo-shell>
        <div slot="controls">
          ${renderCountSelect('Rows', ROW_COUNTS, rowCount, (n) => {
            rowCount = n;
          })}
          ${renderCountSelect('Columns', COLUMN_COUNTS, columnCount, (n) => {
            columnCount = n;
          })}
          <span>${status}</span>
        </div>
        <div class="split">
          <igc-grid-lite
            .data=${data}
            @sorting=${() => (operationStart = performance.now())}
            @sorted=${() => finish('sort')}
            @filtering=${() => (operationStart = performance.now())}
            @filtered=${() => finish('filter')}
          >
            ${columns.map(renderColumn)}
          </igc-grid-lite>
          <aside>
            <demo-json-view label="Timings (ms)" .value=${timings}></demo-json-view>
          </aside>
        </div>
      </demo-shell>
    `,
    document.body
  );
}

load();
