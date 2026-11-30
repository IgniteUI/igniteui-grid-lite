import './shared/setup.js';
import { html, render } from 'lit';
import { guard } from 'lit/directives/guard.js';
import type { ColumnConfiguration, SortingExpression } from '../src/index.js';
import { interactive, NARROW_WIDTH, renderColumn } from './shared/columns.js';
import { byRank, createUsers, type User } from './shared/data.js';

/** The grid as a consumer would use it. No template looks editable: Grid Lite has no editing. */

const data = createUsers();

const BADGE_VARIANTS = { low: 'info', standard: 'success', high: 'danger' } as const;

const INITIAL_SORT: SortingExpression<User>[] = [{ key: 'satisfaction', direction: 'descending' }];

const COLUMNS: ColumnConfiguration<User>[] = [
  { field: 'id', header: 'ID', dataType: 'number', width: NARROW_WIDTH },
  {
    field: 'avatar',
    header: 'Avatar',
    width: NARROW_WIDTH,
    cellTemplate: ({ value }) => html`<igc-avatar shape="circle" .src=${value}></igc-avatar>`,
  },
  { field: 'name' },
  { field: 'age', dataType: 'number' },
  {
    field: 'satisfaction',
    dataType: 'number',
    cellTemplate: ({ value }) => html`<igc-rating readonly .value=${value}></igc-rating>`,
  },
  {
    field: 'priority',
    sortConfiguration: { comparer: byRank },
    cellTemplate: ({ value }) =>
      html`<igc-badge variant=${BADGE_VARIANTS[value]}>${value}</igc-badge>`,
  },
  {
    field: 'email',
    cellTemplate: ({ value }) => html`<span class="email-link">${value}</span>`,
  },
  { field: 'address.city', header: 'City' },
  { field: 'address.country', header: 'Country' },
  {
    field: 'subscribed',
    dataType: 'boolean',
    // `inert`: shows the state without inviting a click.
    cellTemplate: ({ value }) => html`<igc-checkbox inert ?checked=${value}></igc-checkbox>`,
  },
];

const columns = COLUMNS.map(interactive);

let adoptRootStyles = false;

function draw() {
  render(
    html`
      <demo-shell>
        <div slot="controls">
          <igc-switch
            ?checked=${adoptRootStyles}
            @igcChange=${({ detail }: CustomEvent) => {
              adoptRootStyles = detail.checked;
              draw();
            }}
          >
            adopt-root-styles (colors emails)
          </igc-switch>
        </div>
        <igc-grid-lite
          .data=${data}
          .sortingExpressions=${guard([], () => INITIAL_SORT)}
          ?adopt-root-styles=${adoptRootStyles}
        >
          ${columns.map(renderColumn)}
        </igc-grid-lite>
      </demo-shell>
    `,
    document.body
  );
}

draw();
