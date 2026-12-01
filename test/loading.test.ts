import { aTimeout, expect } from '@open-wc/testing';
import { resetMouse, sendMouse } from '@web/test-runner-commands';
import { REMOTE_LOADING_DELAY } from '../src/controllers/loading.js';
import { ariaOf } from '../src/internal/a11y.js';
import GridTestFixture from './utils/grid-fixture.js';
import { NO_MATCH, overlayStates, slotText } from './utils/overlay.js';
import { deferredHook, type HookCall } from './utils/pipeline-hooks.js';
import data, { type TestData } from './utils/test-data.js';

/** Past the delay, with room for a timer that fires late. */
const PAST_DELAY = REMOTE_LOADING_DELAY + 100;

class LoadingFixture extends GridTestFixture<TestData> {
  public get scrim(): HTMLElement | null {
    return this.grid.renderRoot.querySelector('[part~="loading"]');
  }

  /** Whether the overlay renders. Booleans: a failing DOM element assertion stalls the runner. */
  public get hasScrim(): boolean {
    return this.scrim !== null;
  }

  /** Shown text or tags of the `loading` slot: slotted content, else the fallback. */
  public get content(): string[] {
    const slot = this.scrim!.querySelector('slot') as HTMLSlotElement;

    return slot
      .assignedNodes({ flatten: true })
      .filter((node) => node instanceof Element)
      .map((node) => node.textContent?.trim() || node.localName);
  }

  public states(): string[] {
    return overlayStates(this.grid);
  }

  public get ariaBusy() {
    return ariaOf(this.grid)!.ariaBusy;
  }

  /** Whether a pointer at the center of `element` lands in `target`. */
  public hits(element: Element, target: Element | null): boolean {
    const { x, y, width, height } = element.getBoundingClientRect();
    const hit = this.grid.shadowRoot!.elementFromPoint(x + width / 2, y + height / 2);

    return target?.contains(hit) ?? false;
  }

  public async settle() {
    await this.waitForUpdate();
  }
}

describe('Loading', () => {
  const TDD = new LoadingFixture(data);

  beforeEach(async () => await TDD.setUp());
  afterEach(() => TDD.tearDown());

  it('shows nothing by default', () => {
    expect(TDD.hasScrim).to.be.false;
    expect(TDD.states()).to.be.empty;
    expect(TDD.ariaBusy).to.be.null;
  });

  describe('Set by the user', () => {
    beforeEach(async () => await TDD.updateProperty('loading', true));

    it('covers the rows with a busy scrim', () => {
      expect(TDD.hasScrim).to.be.true;
      expect(TDD.grid.rows.length).to.be.greaterThan(0);
      expect(TDD.states()).to.eql(['loading']);
      expect(TDD.ariaBusy).to.equal('true');
    });

    it('shows a circular progress without loading content', () => {
      expect(TDD.content).to.eql(['igc-circular-progress']);
      expect(customElements.get('igc-circular-progress') !== undefined).to.be.true;
    });

    it('shows the loading slot content', async () => {
      slotText(TDD.grid, 'loading', 'Fetching orders');
      await TDD.settle();

      expect(TDD.content).to.eql(['Fetching orders']);
    });

    it('takes the pointer over the body, not over the header and filter rows', async () => {
      await TDD.updateColumns({ field: 'name', filterable: true });

      expect(TDD.hits(TDD.gridBody, TDD.scrim)).to.be.true;
      expect(TDD.hits(TDD.headerRow, TDD.headerRow)).to.be.true;
      expect(TDD.hits(TDD.filterRow.element, TDD.filterRow.element)).to.be.true;
    });

    it('leaves the rows in place', async () => {
      const top = () => TDD.rows.first.element.getBoundingClientRect().top;
      const covered = top();

      await TDD.updateProperty('loading', false);

      expect(covered).to.equal(top());
    });

    it('keeps the body focused when the scrim is clicked', async () => {
      // Off center: the progress sits there.
      const { x, y, width } = TDD.gridBody.getBoundingClientRect();
      TDD.gridBody.focus();

      await sendMouse({ type: 'click', position: [Math.round(x + width / 4), Math.round(y + 10)] });
      await resetMouse();

      expect(TDD.grid.shadowRoot!.activeElement === TDD.gridBody).to.be.true;
    });

    it('keeps keyboard navigation', async () => {
      await TDD.grid.navigateTo(0, { column: 'id', activate: true });
      await TDD.fireNavigationEvent({ key: 'ArrowDown' });

      expect(TDD.rows.byIndex(1).cells.get('id').active).to.be.true;
    });

    it('takes priority over the empty message', async () => {
      await TDD.updateProperty('data', []);

      expect(TDD.states()).to.eql(['loading']);
      expect(TDD.grid.renderRoot.querySelector('[part~="empty"]') === null).to.be.true;

      // The header row only: no message row.
      expect(ariaOf(TDD.grid)!.ariaRowCount).to.equal('1');
    });

    it('takes priority over the no-matches message', async () => {
      await TDD.filter(NO_MATCH);

      expect(TDD.states()).to.eql(['loading']);
    });

    it('leaves when unset', async () => {
      await TDD.updateProperty('data', []);
      await TDD.updateProperty('loading', false);

      expect(TDD.hasScrim).to.be.false;
      expect(TDD.states()).to.eql(['empty']);
      expect(TDD.ariaBusy).to.be.null;
    });
  });

  describe('Remote hooks', () => {
    it('shows at once while a hook runs with no rows to keep', async () => {
      const calls: HookCall<TestData>[] = [];
      TDD.grid.dataPipelineConfiguration = { filter: deferredHook(calls) };
      await TDD.updateProperty('data', []);

      expect(TDD.states()).to.eql(['loading']);

      calls[0].resolve([]);
      await TDD.grid._pipelineComplete;
      await TDD.settle();
      expect(TDD.states()).to.eql(['empty']);
    });

    it('shows while a hook runs past the delay, then leaves', async () => {
      const calls: HookCall<TestData>[] = [];
      TDD.grid.dataPipelineConfiguration = { filter: deferredHook(calls) };
      await TDD.filter(NO_MATCH);

      expect(TDD.states(), 'within the delay').to.be.empty;

      await aTimeout(PAST_DELAY);
      await TDD.settle();
      expect(TDD.states()).to.eql(['loading']);
      expect(TDD.grid.loading, 'reads back only what the user set').to.be.false;

      calls[0].resolve([]);
      await TDD.grid._pipelineComplete;
      await TDD.settle();
      expect(TDD.states()).to.eql(['no-matches']);
    });

    it('survives a reconnect while a hook runs', async () => {
      const calls: HookCall<TestData>[] = [];
      const parent = TDD.grid.parentElement!;
      TDD.grid.dataPipelineConfiguration = { filter: deferredHook(calls) };
      await TDD.filter(NO_MATCH);

      // Detached within the delay: the timer runs on.
      TDD.grid.remove();
      parent.append(TDD.grid);
      await aTimeout(PAST_DELAY);
      await TDD.settle();
      expect(TDD.states()).to.eql(['loading']);

      // Detached while shown: it stays.
      TDD.grid.remove();
      parent.append(TDD.grid);
      await TDD.settle();
      expect(TDD.states()).to.eql(['loading']);

      calls[0].resolve(data);
      await TDD.grid._pipelineComplete;
      await TDD.settle();
      expect(TDD.states()).to.be.empty;
    });

    it('does not show for a hook quicker than the delay', async () => {
      TDD.grid.dataPipelineConfiguration = { filter: ({ data }) => data };
      await TDD.filter({ key: 'name', condition: 'contains', searchTerm: 'a' });

      await aTimeout(PAST_DELAY);
      await TDD.settle();
      expect(TDD.states()).to.be.empty;
    });
  });
});
