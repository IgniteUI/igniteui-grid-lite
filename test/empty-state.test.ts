import { expect, fixture, html, nextFrame } from '@open-wc/testing';
import type { IgcGridLite } from '../src/components/grid.js';
import { ariaOf } from '../src/internal/a11y.js';
import type { ColumnConfiguration } from '../src/internal/types.js';
import GridTestFixture from './utils/grid-fixture.js';
import { NO_MATCH, overlayStates, slotText } from './utils/overlay.js';
import { deferredHook, type HookCall } from './utils/pipeline-hooks.js';
import data, { type TestData } from './utils/test-data.js';

class EmptyStateFixture extends GridTestFixture<TestData> {
  public get message(): HTMLElement | null {
    return this.grid.renderRoot.querySelector('[part~="empty"]');
  }

  /** Shown text, through nested slots. */
  public get messageText(): string {
    const slot = this.message?.querySelector('[role="status"] > slot') as HTMLSlotElement;

    return slot
      .assignedNodes({ flatten: true })
      .map((node) => node.textContent)
      .join('')
      .trim();
  }

  public states(): string[] {
    return overlayStates(this.grid);
  }

  public async slotText(slot: string, text: string) {
    slotText(this.grid, slot, text);
    await this.waitForUpdate();
  }
}

describe('Empty state', () => {
  const TDD = new EmptyStateFixture(data);

  beforeEach(async () => await TDD.setUp());
  afterEach(() => TDD.tearDown());

  it('shows no message while there are rows', () => {
    expect(TDD.message).to.be.null;
    expect(TDD.states()).to.be.empty;
  });

  describe('No records', () => {
    beforeEach(async () => await TDD.updateProperty('data', []));

    it('shows the default text', () => {
      expect(TDD.messageText).to.equal('No records');
      expect(TDD.states()).to.eql(['empty']);
    });

    it('shows the empty slot content', async () => {
      await TDD.slotText('empty', 'No orders yet');

      expect(TDD.messageText).to.equal('No orders yet');
    });

    it('is a full-width row holding a live region', () => {
      const message = TDD.message!;
      const cell = message.querySelector('[role="gridcell"]')!;

      expect(message.getAttribute('role')).to.equal('row');
      expect(message.getAttribute('aria-rowindex')).to.equal('2');
      expect(cell.getAttribute('aria-colspan')).to.equal(`${TDD.columnConfig.length}`);
      expect(cell.querySelector('[role="status"]')).to.exist;

      // One header row and the message row.
      expect(ariaOf(TDD.grid)!.ariaRowCount).to.equal('2');
    });

    it('overlays the body without moving it', () => {
      const grid = TDD.grid.getBoundingClientRect();
      const body = TDD.gridBody.getBoundingClientRect();

      expect(body.left).to.equal(grid.left);
      expect(body.width).to.be.greaterThan(0);
    });

    it('shows rows again when data arrives', async () => {
      await TDD.updateProperty('data', data);

      expect(TDD.message).to.be.null;
      expect(TDD.states()).to.be.empty;
    });
  });

  describe('No matches', () => {
    beforeEach(async () => await TDD.filter(NO_MATCH));

    it('shows the default text', () => {
      expect(TDD.messageText).to.equal('No matching records');
      expect(TDD.states()).to.eql(['no-matches']);
    });

    it('falls back to the empty slot content', async () => {
      await TDD.slotText('empty', 'Nothing here');

      expect(TDD.messageText).to.equal('Nothing here');
    });

    it('prefers the no-matches slot content', async () => {
      await TDD.slotText('empty', 'Nothing here');
      await TDD.slotText('no-matches', 'No orders match');

      expect(TDD.messageText).to.equal('No orders match');
    });

    it('shows rows again when the filter clears', async () => {
      await TDD.clearFilter();

      expect(TDD.message).to.be.null;
      expect(TDD.states()).to.be.empty;
    });

    it('applies to a remote filter hook too', async () => {
      await TDD.clearFilter();
      TDD.grid.dataPipelineConfiguration = { filter: () => [] };
      await TDD.filter({ key: 'name', condition: 'contains', searchTerm: 'a' });
      await TDD.grid._pipelineComplete;

      expect(TDD.states()).to.eql(['no-matches']);
    });

    it('shows no "No records" while a remote run clears the filters', async () => {
      const calls: HookCall<TestData>[] = [];
      TDD.grid.dataPipelineConfiguration = { filter: deferredHook(calls) };

      // The filters clear, but no rows show yet: loading, at once.
      await TDD.clearFilter();
      expect(TDD.states()).to.eql(['loading']);

      calls[0].resolve(data);
      await TDD.grid._pipelineComplete;
      expect(TDD.states()).to.be.empty;
    });
  });

  it('updates the message when a remote hook returns the same array', async () => {
    const none: TestData[] = [];
    TDD.grid.dataPipelineConfiguration = { filter: () => none };
    await TDD.updateProperty('data', [...data]);
    await TDD.grid._pipelineComplete;
    expect(TDD.states()).to.eql(['empty']);

    await TDD.filter(NO_MATCH);
    await TDD.grid._pipelineComplete;
    expect(TDD.states()).to.eql(['no-matches']);
  });

  it('keeps columns set by property when message content is slotted', async () => {
    const columns: ColumnConfiguration<TestData>[] = [{ field: 'id' }, { field: 'name' }];
    const grid = await fixture<IgcGridLite<TestData>>(
      html`<igc-grid-lite .data=${[]} .columns=${columns}></igc-grid-lite>`
    );

    slotText(grid, 'empty', 'No records yet');
    await nextFrame();
    await grid.updateComplete;

    expect(grid.columns.map((column) => column.field)).to.eql(['id', 'name']);
  });
});
