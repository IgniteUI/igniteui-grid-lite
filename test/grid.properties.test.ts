import { elementUpdated, expect, fixture, fixtureCleanup, html, nextFrame } from '@open-wc/testing';
import sinon from 'sinon';
import type { IgcGridLiteColumn } from '../src/components/column.js';
import { IgcGridLite } from '../src/components/grid.js';
import { GRID_COLUMN_TAG } from '../src/internal/tags.js';
import type { ColumnConfiguration } from '../src/internal/types.js';
import type { FilterExpression } from '../src/operations/filter/types.js';
import type { SortingExpression } from '../src/operations/sort/types.js';
import GridTestFixture from './utils/grid-fixture.js';
import testData from './utils/test-data.js';
import data, { type TestData } from './utils/test-data.js';

class InitialDataStateFixture<T extends TestData> extends GridTestFixture<T> {
  public sortState: SortingExpression<TestData>[] = [
    { key: 'active', direction: 'descending' },
    { key: 'id', direction: 'descending' },
  ];
  public filterState: FilterExpression<TestData>[] = [
    { key: 'importance', condition: 'equals', searchTerm: 'low' },
    { key: 'importance', condition: 'equals', searchTerm: 'high', criteria: 'or' },
  ];

  public override setupTemplate() {
    return html`
      <igc-grid-lite
        .data=${this.data}
        .sortingExpressions=${this.sortState}
        .filterExpressions=${this.filterState}
      >
        ${this.columnConfig.map(
          (col) =>
            html`<igc-grid-lite-column
              .field=${col.field}
              ?filterable=${col.filterable}
              ?sortable=${col.sortable}
              .width=${col.width}
              .header=${col.header}
              .cellTemplate=${col.cellTemplate}
              .headerTemplate=${col.headerTemplate}
              .dataType=${col.dataType}
              ?resizable=${col.resizable}
              ?hidden=${col.hidden}
            ></igc-grid-lite-column>`
        )}
      </igc-grid-lite>
    `;
  }
}

class AutoGenerateFixture<T extends TestData> extends GridTestFixture<T> {
  public override setupTemplate() {
    return html`
      <igc-grid-lite
        auto-generate
        .data=${this.data}
      ></igc-grid-lite>
    `;
  }
}

const TDD = new GridTestFixture(data);
const dataStateTDD = new InitialDataStateFixture(data);
const autoGenerateTDD = new AutoGenerateFixture(data);

/**
 * Fixture covering the edge case where sort/filter expressions are set on the grid
 * before any column elements are slotted. The grid is created without columns, and columns
 * are appended (slotted) dynamically after creation.
 */
class LateColumnSlottingFixture<T extends TestData> extends GridTestFixture<T> {
  public sortState: SortingExpression<TestData>[] = [{ key: 'id', direction: 'descending' }];
  public filterState: FilterExpression<TestData>[] = [
    { key: 'importance', condition: 'equals', searchTerm: 'high' },
  ];

  public override setupTemplate() {
    return html`
      <igc-grid-lite
        .data=${this.data}
        .sortingExpressions=${this.sortState}
        .filterExpressions=${this.filterState}
      ></igc-grid-lite>
    `;
  }

  public async slotColumns(columnConfig = this.columnConfig) {
    for (const col of columnConfig) {
      const elem = Object.assign(document.createElement(GRID_COLUMN_TAG), {
        field: col.field,
        dataType: col.dataType ?? 'string',
        filterable: col.filterable ?? false,
        sortable: col.sortable ?? false,
      });
      this.grid.appendChild(elem);
    }
    await Promise.all([elementUpdated(this.grid), nextFrame]);
    await nextFrame();
  }
}

describe('Grid auto-generate column configuration', () => {
  const keys = new Set(Object.keys(testData[0]));
  beforeEach(async () => await autoGenerateTDD.setUp());
  afterEach(() => autoGenerateTDD.tearDown());

  it('Default', async () => {
    for (const { field } of autoGenerateTDD.grid.columns) {
      expect(keys.has(field)).to.be.true;
    }

    expect(autoGenerateTDD.grid.rows).lengthOf(testData.length);
  });

  it('Resetting the columns collection re-runs auto generation', async () => {
    expect(autoGenerateTDD.grid.columns).lengthOf(keys.size);

    autoGenerateTDD.grid.columns = [];
    expect(autoGenerateTDD.grid.columns).to.be.empty;

    await autoGenerateTDD.updateProperty('data', [{ alpha: 1, beta: 'x' }] as any);

    expect(autoGenerateTDD.grid.columns.map((column) => column.field)).to.eql(['alpha', 'beta']);
  });
});

describe('Grid properties (initial bindings)', () => {
  beforeEach(async () => await dataStateTDD.setUp());
  afterEach(() => dataStateTDD.tearDown());

  it('Initial data state applied', async () => {
    expect(dataStateTDD.rows.first.data.id).to.equal(8);
    expect(dataStateTDD.rows.last.data.id).to.equal(2);

    expect(dataStateTDD.rows.first.data.active).to.equal(true);
    expect(dataStateTDD.rows.last.data.active).to.equal(false);

    const importanceValues = new Set(['low', 'high']);

    for (const row of dataStateTDD.grid.rows) {
      expect(importanceValues.has(row.data!.importance)).to.be.true;
    }
  });
});

describe('Grid properties', () => {
  beforeEach(async () => await TDD.setUp());
  afterEach(() => TDD.tearDown());

  it('Sort expressions late binding (set)', async () => {
    await TDD.updateProperty('sortingExpressions', [{ key: 'id', direction: 'descending' }]);
    expect(TDD.rows.first.data.id).to.equal(8);
  });

  it('Filter expressions late binding (set)', async () => {
    await TDD.updateColumns({ field: 'id', dataType: 'number' });
    await TDD.updateProperty('filterExpressions', [
      { key: 'id', condition: 'greaterThanOrEqual', searchTerm: 8 },
    ]);

    expect(TDD.grid.totalItems).to.equal(1);
    expect(TDD.rows.first.data.id).to.equal(8);
  });

  it('Sort expressions late binding replaces previous state', async () => {
    await TDD.updateProperty('sortingExpressions', [{ key: 'id', direction: 'descending' }]);
    expect(TDD.grid.sortingExpressions).lengthOf(1);
    expect(TDD.rows.first.data.id).to.equal(8);

    await TDD.updateProperty('sortingExpressions', [{ key: 'name', direction: 'ascending' }]);
    expect(TDD.grid.sortingExpressions).lengthOf(1);
    expect(TDD.grid.sortingExpressions[0].key).to.equal('name');
  });

  it('Sort expressions late binding clears state with empty array', async () => {
    await TDD.updateProperty('sortingExpressions', [{ key: 'id', direction: 'descending' }]);
    expect(TDD.grid.sortingExpressions).lengthOf(1);

    await TDD.updateProperty('sortingExpressions', []);
    expect(TDD.grid.sortingExpressions).lengthOf(0);
  });

  it('Filter expressions late binding replaces previous state', async () => {
    await TDD.updateColumns({ field: 'id', dataType: 'number' });
    await TDD.updateProperty('filterExpressions', [
      { key: 'id', condition: 'greaterThanOrEqual', searchTerm: 8 },
    ]);
    expect(TDD.grid.filterExpressions).lengthOf(1);
    expect(TDD.grid.totalItems).to.equal(1);

    await TDD.updateProperty('filterExpressions', [
      { key: 'name', condition: 'startsWith', searchTerm: 'A' },
    ]);
    expect(TDD.grid.filterExpressions).lengthOf(1);
    expect(TDD.grid.filterExpressions[0].key).to.equal('name');
  });

  it('Filter expressions late binding clears state with empty array', async () => {
    await TDD.updateColumns({ field: 'id', dataType: 'number' });
    await TDD.updateProperty('filterExpressions', [
      { key: 'id', condition: 'greaterThanOrEqual', searchTerm: 8 },
    ]);
    expect(TDD.grid.filterExpressions).lengthOf(1);
    expect(TDD.grid.totalItems).to.equal(1);

    await TDD.updateProperty('filterExpressions', []);
    expect(TDD.grid.filterExpressions).lengthOf(0);
    expect(TDD.grid.totalItems).to.equal(data.length);
  });

  it('Sort expressions (get)', async () => {
    await TDD.sort([
      { key: 'name', direction: 'descending' },
      { key: 'id', direction: 'ascending' },
    ]);

    expect(TDD.grid.sortingExpressions).lengthOf(2);
  });

  it('Filter expressions (get)', async () => {
    await TDD.updateColumns({ field: 'id', dataType: 'number' });
    await TDD.filter([
      { key: 'name', condition: 'startsWith', searchTerm: 'a' },
      { key: 'name', condition: 'contains', searchTerm: 'a' },
      { key: 'id', condition: 'greaterThan', searchTerm: 3 },
    ]);

    expect(TDD.grid.filterExpressions).lengthOf(3);
  });

  it('Sort expressions (get) returns copies', async () => {
    await TDD.sort({ key: 'id', direction: 'ascending' });

    const [expression] = TDD.grid.sortingExpressions;
    expression.direction = 'descending';

    expect(TDD.grid.sortingExpressions[0].direction).to.equal('ascending');
  });

  it('Filter expressions (get) returns copies', async () => {
    await TDD.filter({ key: 'name', condition: 'contains', searchTerm: 'a' });

    const [expression] = TDD.grid.filterExpressions;
    expression.searchTerm = 'b';

    expect(TDD.grid.filterExpressions[0].searchTerm).to.equal('a');
    expect(TDD.grid.totalItems).to.equal(2);
  });

  it('filter() does not mutate the passed expressions', async () => {
    const expression: FilterExpression<TestData> = {
      key: 'name',
      condition: 'contains',
      searchTerm: 'a',
    };

    await TDD.filter(expression);

    expect(expression.condition).to.equal('contains');
    expect(expression.criteria).to.be.undefined;
  });
});

describe('Grid properties (late column slotting)', () => {
  const lateSlotTDD = new LateColumnSlottingFixture(data);

  beforeEach(async () => await lateSlotTDD.setUp());
  afterEach(() => lateSlotTDD.tearDown());

  it('filterExpressions getter returns stored expressions before columns are slotted', () => {
    expect(lateSlotTDD.grid.filterExpressions).lengthOf(lateSlotTDD.filterState.length);
  });

  it('sortingExpressions getter returns stored expressions before columns are slotted', () => {
    expect(lateSlotTDD.grid.sortingExpressions).lengthOf(lateSlotTDD.sortState.length);
  });

  it('filter is applied to data after columns are slotted', async () => {
    // Data is unfiltered before columns arrive
    expect(lateSlotTDD.grid.totalItems).to.equal(data.length);

    await lateSlotTDD.slotColumns([{ field: 'importance', dataType: 'string', filterable: true }]);

    // Only 'high' importance rows
    expect(lateSlotTDD.grid.totalItems).to.equal(
      data.filter((d) => d.importance === 'high').length
    );
    for (const row of lateSlotTDD.grid.rows) {
      expect(row.data!.importance).to.equal('high');
    }
  });

  it('sort is applied to data after columns are slotted', async () => {
    // Both the sorted and the filtered column are slotted, so neither expression
    // depends on state left behind by another test.
    await lateSlotTDD.slotColumns([
      { field: 'id' },
      { field: 'importance', dataType: 'string', filterable: true },
    ]);

    const ids = data.filter((d) => d.importance === 'high').map((d) => d.id);

    // Sorted descending by id — first row should have the highest id
    expect(lateSlotTDD.grid.totalItems).to.equal(ids.length);
    expect(lateSlotTDD.rows.first.data.id).to.equal(Math.max(...ids));
  });

  it('filterExpressions getter still returns expressions after columns are slotted', async () => {
    await lateSlotTDD.slotColumns([{ field: 'importance', dataType: 'string', filterable: true }]);

    expect(lateSlotTDD.grid.filterExpressions).lengthOf(lateSlotTDD.filterState.length);
  });
});

describe('Grid properties (unresolved filter expressions)', () => {
  const unresolvedTDD = new LateColumnSlottingFixture(data);
  unresolvedTDD.filterState = [
    { key: 'nosuchfield', condition: 'contains', searchTerm: 'x' },
  ] as unknown as FilterExpression<TestData>[];

  beforeEach(async () => await unresolvedTDD.setUp());
  afterEach(() => unresolvedTDD.tearDown());

  it('An expression for a never slotted column does not break the pipeline', async () => {
    await unresolvedTDD.slotColumns([{ field: 'id' }]);
    await unresolvedTDD.sort({ key: 'id', direction: 'ascending' });

    // The condition stays a raw string, so the expression is ignored instead of throwing.
    expect(unresolvedTDD.grid.totalItems).to.equal(data.length);
    expect(unresolvedTDD.rows.first.data.id).to.equal(Math.min(...data.map((d) => d.id)));
  });
});

describe('Grid properties (expressions resolve against columns)', () => {
  type Item = { id: number; name: string };

  // Reverse code point order: b > a > B > A.
  const comparer = (a: string, b: string) => (a < b ? 1 : a > b ? -1 : 0);
  const items: Item[] = [
    { id: 1, name: 'A' },
    { id: 2, name: 'B' },
    { id: 3, name: 'a' },
    { id: 4, name: 'b' },
  ];
  const columns: ColumnConfiguration<Item>[] = [
    { field: 'id', dataType: 'number' },
    { field: 'name', sortable: true, sortingCaseSensitive: true, sortConfiguration: { comparer } },
  ];
  const plainColumns: ColumnConfiguration<Item>[] = [
    { field: 'id', dataType: 'number' },
    { field: 'name', sortable: true, filterable: true },
  ];

  function createGrid() {
    IgcGridLite.register();
    const grid = document.createElement(IgcGridLite.tagName) as IgcGridLite<Item>;
    grid.data = items;
    return grid;
  }

  async function mount(grid: IgcGridLite<Item>) {
    await fixture(grid);
    await grid._pipelineComplete;
  }

  function names(grid: IgcGridLite<Item>) {
    return grid.dataView.map((r) => r.name);
  }

  afterEach(() => {
    sinon.restore();
    fixtureCleanup();
  });

  it('applies the column sort configuration when columns are set first', async () => {
    const grid = createGrid();
    grid.columns = columns;
    grid.sortingExpressions = [{ key: 'name', direction: 'ascending' }];
    await mount(grid);

    expect(grid.dataView.map((r) => r.name)).to.eql(['b', 'a', 'B', 'A']);
  });

  it('applies the column sort configuration when columns are set later', async () => {
    const grid = createGrid();
    grid.sortingExpressions = [{ key: 'name', direction: 'ascending' }];
    await mount(grid);

    grid.columns = columns;
    await grid._pipelineComplete;

    expect(grid.dataView.map((r) => r.name)).to.eql(['b', 'a', 'B', 'A']);
  });

  it('applies filter expressions when columns are set first', async () => {
    const grid = createGrid();
    grid.columns = columns;
    grid.filterExpressions = [{ key: 'name', condition: 'contains', searchTerm: 'a' }];
    await mount(grid);

    expect(grid.dataView.map((r) => r.name)).to.eql(['A', 'a']);
  });

  it("does not store expressions with direction 'none'", async () => {
    const grid = createGrid();
    grid.columns = columns;
    grid.sortingExpressions = [{ key: 'name', direction: 'none' }];
    await mount(grid);

    expect(grid.sortingExpressions).to.be.empty;
  });

  it('runs the remote data hooks on first load', async () => {
    const sort = sinon.spy(({ data }: { data: Item[] }) => data);
    const grid = createGrid();
    grid.columns = columns;
    grid.dataPipelineConfiguration = { sort };
    await mount(grid);

    expect(sort.callCount).to.equal(1);
  });

  it('runs the remote data hooks once on first load with expressions', async () => {
    const sort = sinon.spy(({ data }: { data: Item[] }) => data);
    const grid = createGrid();
    grid.columns = columns;
    grid.sortingExpressions = [{ key: 'name', direction: 'ascending' }];
    grid.dataPipelineConfiguration = { sort };
    await mount(grid);

    expect(sort.callCount).to.equal(1);
  });

  it('does not re-run the remote data hooks for column changes the query ignores', async () => {
    const sort = sinon.spy(({ data }: { data: Item[] }) => data);
    const grid = createGrid();
    grid.columns = columns;
    grid.dataPipelineConfiguration = { sort };
    await mount(grid);
    sort.resetHistory();

    grid.columns = columns.map((column) => ({ ...column, header: 'Header' }));
    await grid._pipelineComplete;

    expect(sort.callCount).to.equal(0);
  });

  it('re-applies the sort to data changed in place', async () => {
    const grid = createGrid();
    grid.data = [...items];
    grid.sortingExpressions = [{ key: 'id', direction: 'descending' }];
    await mount(grid);

    grid.data.push({ id: 5, name: 'C' });
    grid.requestUpdate('data');
    await grid._pipelineComplete;

    expect(grid.dataView.map((r) => r.id)).to.eql([5, 4, 3, 2, 1]);
  });

  it('applies the column sort configuration to sorting set after render, before its column', async () => {
    const grid = createGrid();
    await mount(grid);

    grid.sortingExpressions = [{ key: 'name', direction: 'ascending' }];
    await grid._pipelineComplete;

    grid.columns = columns;
    await grid._pipelineComplete;

    expect(names(grid)).to.eql(['b', 'a', 'B', 'A']);
  });

  it('keeps a filter set after render, before its column, and applies it once the column arrives', async () => {
    const grid = createGrid();
    await mount(grid);

    grid.filterExpressions = [{ key: 'name', condition: 'contains', searchTerm: 'a' }];
    await grid._pipelineComplete;

    // Unresolved: reported back, no effect yet.
    expect(grid.filterExpressions).lengthOf(1);
    expect(grid.dataView).lengthOf(items.length);

    grid.columns = plainColumns;
    await grid._pipelineComplete;

    expect(names(grid)).to.eql(['A', 'a']);
  });

  it('follows a later change of the column sort configuration', async () => {
    const grid = createGrid();
    grid.columns = plainColumns;
    await mount(grid);

    grid.sortingExpressions = [{ key: 'name', direction: 'ascending' }];
    await grid._pipelineComplete;

    grid.columns = columns;
    await grid._pipelineComplete;

    expect(names(grid)).to.eql(['b', 'a', 'B', 'A']);
  });

  it('follows a later change of the column filtering case sensitivity', async () => {
    IgcGridLite.register();
    const grid = await fixture<IgcGridLite<Item>>(html`
      <igc-grid-lite .data=${items}>
        <igc-grid-lite-column field="name" filterable></igc-grid-lite-column>
      </igc-grid-lite>
    `);
    await nextFrame();

    grid.filterExpressions = [{ key: 'name', condition: 'contains', searchTerm: 'a' }];
    await grid._pipelineComplete;
    expect(names(grid)).to.eql(['A', 'a']);

    const column = grid.querySelector<IgcGridLiteColumn<Item>>(GRID_COLUMN_TAG)!;
    column.filteringCaseSensitive = true;
    await elementUpdated(column);
    await grid._pipelineComplete;

    expect(names(grid)).to.eql(['a']);
  });

  it('keeps a filter condition its column data type lacks, without effect', async () => {
    const error = sinon.stub(console, 'error');
    const warn = sinon.stub(console, 'warn');
    const grid = createGrid();
    grid.columns = plainColumns;
    await mount(grid);

    grid.filterExpressions = [{ key: 'name', condition: 'contains', searchTerm: 'a' }];
    await grid._pipelineComplete;
    expect(names(grid)).to.eql(['A', 'a']);

    // `number` offers no `contains`.
    grid.filterExpressions = [
      { key: 'id', condition: 'contains', searchTerm: 1 } as unknown as FilterExpression<Item>,
    ];
    await grid._pipelineComplete;

    expect(grid.filterExpressions).lengthOf(1);
    expect(grid.dataView).lengthOf(items.length);
    expect(error.callCount).to.equal(0);
    expect(warn.callCount).to.equal(1);
  });
});
