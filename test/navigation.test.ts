import { elementUpdated, expect, fixture, fixtureCleanup, html, nextFrame } from '@open-wc/testing';
import { IgcVirtualScrollComponent } from 'igniteui-webcomponents';
import type { TemplateResult } from 'lit';
import sinon from 'sinon';
import type { IgcGridLiteColumn } from '../src/components/column.js';
import { IgcGridLite } from '../src/components/grid.js';
import { GRID_COLUMN_TAG, GRID_TAG } from '../src/internal/tags.js';

interface Item {
  id: number;
  name: string;
  city: string;
}

const FIELDS = ['id', 'name', 'city'] as const;

const data: Item[] = [
  { id: 1, name: 'Anna', city: 'Sofia' },
  { id: 2, name: 'Boris', city: 'Varna' },
  { id: 3, name: 'Clara', city: 'Burgas' },
  { id: 4, name: 'Doris', city: 'Ruse' },
];

function gridTemplate(hidden: string[] = [], items: Item[] = data): TemplateResult {
  return html`
    <igc-grid-lite .data=${items} style="height: 300px">
      ${FIELDS.map(
        (field) =>
          html`<igc-grid-lite-column
            .field=${field}
            ?hidden=${hidden.includes(field)}
          ></igc-grid-lite-column>`
      )}
    </igc-grid-lite>
  `;
}

function bodyOf(grid: IgcGridLite<Item>): IgcVirtualScrollComponent {
  return grid.renderRoot.querySelector(IgcVirtualScrollComponent.tagName)!;
}

async function setup(...templates: TemplateResult[]): Promise<IgcGridLite<Item>[]> {
  IgcGridLite.register();

  const wrapper = await fixture<HTMLDivElement>(
    html`<div style="height: 800px">${templates}</div>`
  );
  const grids = Array.from(wrapper.querySelectorAll<IgcGridLite<Item>>(GRID_TAG));

  await Promise.all(grids.map((grid) => bodyOf(grid).layoutComplete));

  return grids;
}

async function press(grid: IgcGridLite<Item>, key: string): Promise<KeyboardEvent> {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    composed: true,
    cancelable: true,
  });

  bodyOf(grid).dispatchEvent(event);
  await Promise.all([elementUpdated(grid), nextFrame()]);
  await nextFrame();

  return event;
}

function columnOf(grid: IgcGridLite<Item>, field: keyof Item): IgcGridLiteColumn {
  const columns = grid.querySelectorAll<IgcGridLiteColumn>(GRID_COLUMN_TAG);
  return Array.from(columns).find((column) => column.field === field)!;
}

/** The active cell of a grid as a plain node, or undefined when nothing is active. */
function activeCell(grid: IgcGridLite<Item>) {
  for (const row of grid.rows) {
    const cell = row.cells.find((each) => each.active);

    if (cell) {
      return { row: row.index, column: cell.column.field };
    }
  }

  return undefined;
}

describe('Grid navigation', () => {
  afterEach(() => fixtureCleanup());

  describe('Per-instance state', () => {
    it('Keyboard navigation in one grid is not affected by another', async () => {
      const [first, second] = await setup(gridTemplate(), gridTemplate());

      await first.navigateTo(0, { column: 'id', activate: true });
      await second.navigateTo(2, { column: 'city', activate: true });

      await press(first, 'ArrowDown');

      expect(activeCell(first)).to.eql({ row: 1, column: 'id' });
      expect(activeCell(second)).to.eql({ row: 2, column: 'city' });
    });

    it('Disconnecting a grid does not reset another', async () => {
      const [first, second] = await setup(gridTemplate(), gridTemplate());

      await first.navigateTo(0, { column: 'id', activate: true });
      await second.navigateTo(1, { column: 'name', activate: true });

      first.remove();
      await nextFrame();

      await press(second, 'ArrowDown');
      expect(activeCell(second)).to.eql({ row: 2, column: 'name' });
    });

    it('A reconnected grid keeps its active cell', async () => {
      const [grid] = await setup(gridTemplate());
      const parent = grid.parentElement!;

      await grid.navigateTo(1, { column: 'name', activate: true });
      grid.remove();
      parent.append(grid);
      await bodyOf(grid).layoutComplete;

      await press(grid, 'ArrowDown');

      expect(activeCell(grid)).to.eql({ row: 2, column: 'name' });
    });
  });

  describe('Grid updates', () => {
    it('Activation does not update the grid', async () => {
      const [grid] = await setup(gridTemplate());
      const render = sinon.spy(grid as any, 'render');

      await grid.navigateTo(1, { column: 'name', activate: true });
      await press(grid, 'ArrowDown');
      grid.rows[0].cells[0].click();
      await elementUpdated(grid);

      expect(activeCell(grid)).to.eql({ row: 0, column: 'id' });
      expect(render.callCount).to.equal(0);
    });
  });

  describe('navigateTo activation', () => {
    it('Activation without a column falls back to the first visible column', async () => {
      const [grid] = await setup(gridTemplate());

      await grid.navigateTo(1, { activate: true });

      expect(activeCell(grid)).to.eql({ row: 1, column: 'id' });
    });

    it('Activation without a column keeps the current column', async () => {
      const [grid] = await setup(gridTemplate());

      await grid.navigateTo(0, { column: 'city', activate: true });
      await grid.navigateTo(2, { activate: true });

      expect(activeCell(grid)).to.eql({ row: 2, column: 'city' });
    });

    it('Activation without a column leaves a hidden active column', async () => {
      const [grid] = await setup(gridTemplate());

      await grid.navigateTo(0, { column: 'name', activate: true });
      columnOf(grid, 'name').hidden = true;
      await elementUpdated(grid);

      await grid.navigateTo(2, { activate: true });

      expect(activeCell(grid)).to.eql({ row: 2, column: 'id' });
    });
  });

  describe('Fewer rows', () => {
    it('ArrowRight past the last row lands on the last row', async () => {
      const [grid] = await setup(gridTemplate());

      await grid.navigateTo(3, { column: 'id', activate: true });
      grid.data = data.slice(0, 2);
      await bodyOf(grid).layoutComplete;

      await press(grid, 'ArrowRight');

      expect(activeCell(grid)).to.eql({ row: 1, column: 'name' });
    });
  });

  describe('Hidden columns', () => {
    it('ArrowRight skips a hidden column', async () => {
      const [grid] = await setup(gridTemplate(['name']));

      await grid.navigateTo(0, { column: 'id', activate: true });
      await press(grid, 'ArrowRight');

      expect(activeCell(grid)).to.eql({ row: 0, column: 'city' });
    });

    it('ArrowLeft skips a hidden column', async () => {
      const [grid] = await setup(gridTemplate(['name']));

      await grid.navigateTo(0, { column: 'city', activate: true });
      await press(grid, 'ArrowLeft');

      expect(activeCell(grid)).to.eql({ row: 0, column: 'id' });
    });

    it('ArrowDown from a hidden active column lands on the first visible one', async () => {
      const [grid] = await setup(gridTemplate());

      await grid.navigateTo(0, { column: 'name', activate: true });
      columnOf(grid, 'name').hidden = true;
      await elementUpdated(grid);

      await press(grid, 'ArrowDown');

      expect(activeCell(grid)).to.eql({ row: 1, column: 'id' });
    });

    it('Initial position is the first visible column', async () => {
      const [grid] = await setup(gridTemplate(['id']));

      await press(grid, 'ArrowDown');

      expect(activeCell(grid)).to.eql({ row: 1, column: 'name' });
    });
  });

  describe('Empty grid', () => {
    it('Keys do nothing without columns and rows', async () => {
      const [grid] = await setup(html`<igc-grid-lite style="height: 300px"></igc-grid-lite>`);
      const event = await press(grid, 'ArrowDown');

      expect(event.defaultPrevented).to.be.false;
      expect(activeCell(grid)).to.be.undefined;
    });
  });
});
