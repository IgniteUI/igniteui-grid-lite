import { expect, nextFrame, waitUntil } from '@open-wc/testing';
import sinon from 'sinon';
import { SORT_ICON_ASCENDING, SORT_ICON_DESCENDING } from '../../src/internal/constants.js';
import type { Keys } from '../../src/internal/types.js';
import type { SortingExpression } from '../../src/operations/sort/types.js';
import GridTestFixture from '../utils/grid-fixture.js';
import data, { importanceComparer, type TestData } from '../utils/test-data.js';

class SortFixture<T extends object> extends GridTestFixture<T> {
  public override updateConfig(): void {
    this.columnConfig = this.columnConfig.map((config) => ({ ...config, sortable: true }));
  }

  public sortDOMExists(key: Keys<T>) {
    expect(this.headers.get(key).sortPart).to.exist;
  }

  public sortDOMDoesNotExist(key: Keys<T>) {
    expect(this.headers.get(key).sortPart).to.not.exist;
  }

  public columnIsSorted(key: Keys<T>) {
    expect(this.headers.get(key).isSorted).to.be.true;
  }

  public columnIsNotSorted(key: Keys<T>) {
    expect(this.headers.get(key).isSorted).to.be.false;
  }

  public indicatorExists(key: Keys<T>) {
    expect(this.headers.get(key).sortIcon).to.exist;
  }

  public indicatorDoesNotExist(key: Keys<T>) {
    expect(this.headers.get(key).sortIcon).to.not.exist;
  }

  public indicatorIsAscending(key: Keys<T>) {
    expect(this.headers.get(key).sortIcon.name).to.equal(SORT_ICON_ASCENDING);
  }

  public indicatorIsDescending(key: Keys<T>) {
    expect(this.headers.get(key).sortIcon.name).to.equal(SORT_ICON_DESCENDING);
  }
}

const TDD = new SortFixture(data);

describe('Grid UI sort', () => {
  beforeEach(async () => {
    await TDD.setUp();
  });

  afterEach(() => {
    TDD.tearDown();
  });

  describe('Default UI', () => {
    const keys = ['id', 'address.city'] as const;

    for (const key of keys) {
      it('Sort icons state', async () => {
        // Default sort DOM state
        TDD.sortDOMExists(key);
        TDD.columnIsNotSorted(key);

        // Ascending state
        await TDD.sortHeader(key);
        TDD.indicatorIsAscending(key);
        TDD.columnIsSorted(key);

        // Descending state
        await TDD.sortHeader(key);
        TDD.indicatorIsDescending(key);
        TDD.columnIsSorted(key);
      });
    }

    it('Non-sortable columns have no sort DOM', async () => {
      await TDD.updateColumns({ field: 'id', sortable: false });
      TDD.sortDOMDoesNotExist('id');
    });

    it('Single sort by clicking', async () => {
      // Ascending
      await TDD.sortHeader('id');
      expect(TDD.rows.first.data.id).to.equal(1);

      // Descending
      await TDD.sortHeader('id');
      expect(TDD.rows.first.data.id).to.equal(8);
    });

    it('Multiple sort by clicking', async () => {
      // Ascending `active` & ascending `id`
      await TDD.sortHeader('active');
      await TDD.sortHeader('id');
      expect(TDD.rows.first.data.active).to.equal(false);
      expect(TDD.rows.first.data.id).to.equal(1);

      // Ascending `active` & descending `id`
      await TDD.sortHeader('id');
      expect(TDD.rows.first.data.active).to.equal(false);
      expect(TDD.rows.first.data.id).to.equal(6);
    });
  });

  describe('Grid sorting configuration', () => {
    it('Switching the sort mode refreshes the headers', async () => {
      await TDD.sortHeader('id');
      expect(TDD.headers.get('id').sortIndex).to.equal('1');

      await TDD.updateProperty('sortingOptions', { mode: 'single' });
      expect(TDD.headers.get('id').sortIndex).to.be.null;
    });

    it('Single sort with tri-state', async () => {
      await TDD.updateProperty('sortingOptions', { mode: 'single' });

      // ASC
      await TDD.sortHeader('id');
      TDD.indicatorIsAscending('id');
      TDD.columnIsSorted('id');

      // ASC by `active`, reset `id`
      await TDD.sortHeader('active');

      TDD.columnIsNotSorted('id');
      TDD.columnIsSorted('active');
      TDD.indicatorIsAscending('active');

      // ASC -> DESC
      await TDD.sortHeader('active');
      TDD.indicatorIsDescending('active');

      // Reset
      await TDD.sortHeader('active');
      TDD.columnIsNotSorted('active');
    });

    it('Multiple sort with tri-state', async () => {
      // ASC
      await TDD.sortHeader('id');

      // ASC -> DESC
      await TDD.sortHeader('active');
      await TDD.sortHeader('active');

      TDD.indicatorIsAscending('id');
      TDD.indicatorIsDescending('active');
      TDD.columnIsSorted('id');
      TDD.columnIsSorted('active');

      // Reset
      await TDD.sortHeader('active');

      TDD.indicatorIsAscending('id');
      TDD.columnIsNotSorted('active');
    });
  });

  describe('Events', () => {
    it('Event sequence', async () => {
      const spy = sinon.spy(TDD.grid, 'emitEvent');

      await TDD.sortHeader('id');
      expect(spy.callCount).to.equal(2);
      expect(TDD.rows.first.data.id).to.equal(1);

      expect(spy.firstCall.firstArg).to.equal('sorting');
      expect(spy.firstCall.lastArg).to.eql({
        detail: {
          key: 'id',
          direction: 'ascending',
        },
        cancelable: true,
      });

      expect(spy.lastCall.firstArg).to.equal('sorted');
      expect(spy.lastCall.lastArg).to.eql({
        detail: {
          key: 'id',
          direction: 'ascending',
        },
      });

      spy.resetHistory();

      await TDD.sortHeader('id');

      expect(spy.callCount).to.equal(2);
      expect(TDD.rows.first.data.id).to.equal(8);

      expect(spy.firstCall.firstArg).to.equal('sorting');
      expect(spy.firstCall.lastArg).to.eql({
        detail: {
          key: 'id',
          direction: 'descending',
        },
        cancelable: true,
      });

      expect(spy.lastCall.firstArg).to.equal('sorted');
      expect(spy.lastCall.lastArg).to.eql({
        detail: {
          key: 'id',
          direction: 'descending',
        },
      });
    });

    it('Cancellable sorting event', async () => {
      // ASC sort
      await TDD.sortHeader('id');

      TDD.grid.addEventListener('sorting', (e) => e.preventDefault(), { once: true });
      const spy = sinon.spy(TDD.grid, 'emitEvent');

      // DESC sort
      await TDD.sortHeader('id');

      expect(spy.callCount).to.equal(1);
      expect(TDD.rows.first.data.id).to.equal(1);
    });

    it('`sorted` is emitted after the data view is updated', async () => {
      // Stands in for a remote sort - the result lands after the update which starts it.
      TDD.grid.dataPipelineConfiguration = {
        sort: async ({ data }) => {
          await Promise.resolve();
          return [...data].reverse();
        },
      };

      let idOnSorted = -1;
      TDD.grid.addEventListener(
        'sorted',
        () => {
          idOnSorted = TDD.grid.dataView[0].id;
        },
        { once: true }
      );

      await TDD.sortHeader('id');

      expect(idOnSorted).to.equal(8);
    });

    it('`sorted` waits for the latest run when a newer sort supersedes it', async () => {
      // Stands in for a remote sort - the test controls the response order.
      const calls: { data: TestData[]; resolve: (view: TestData[]) => void }[] = [];
      TDD.grid.dataPipelineConfiguration = {
        sort: ({ data }) => new Promise((resolve) => calls.push({ data, resolve })),
      };

      const idsOnSorted: number[] = [];
      TDD.grid.addEventListener('sorted', () => idsOnSorted.push(TDD.grid.dataView[0].id));

      // Ascending, then descending, both pending.
      await TDD.sortHeader('id');
      await TDD.sortHeader('id');

      // The superseded run settles a frame before the latest one and is discarded.
      calls[0].resolve([...calls[0].data]);
      await nextFrame();
      calls[1].resolve([...calls[1].data].reverse());
      await waitUntil(() => idsOnSorted.length === 2);

      expect(idsOnSorted).to.eql([8, 8]);
    });

    it('Canceling `sorting` leaves the sort state untouched', async () => {
      await TDD.sortHeader('id');

      let stateDuringDispatch: SortingExpression<TestData>[] = [];
      TDD.grid.addEventListener(
        'sorting',
        (e) => {
          stateDuringDispatch = TDD.grid.sortingExpressions;
          e.preventDefault();
        },
        { once: true }
      );

      await TDD.sortHeader('id');

      // The listener must not observe the pending descending direction.
      expect(stateDuringDispatch).lengthOf(1);
      expect(stateDuringDispatch[0].direction).to.equal('ascending');

      expect(TDD.grid.sortingExpressions[0].direction).to.equal('ascending');
      expect(TDD.rows.first.data.id).to.equal(1);
      TDD.indicatorIsAscending('id');
    });

    it('Modify event arguments mid-flight', async () => {
      const spy = sinon.spy(TDD.grid, 'emitEvent');
      TDD.grid.addEventListener(
        'sorting',
        (e) => {
          e.detail.direction = 'descending';
        },
        { once: true }
      );

      // Click for ASC sort, but modify to DESC in the handler
      await TDD.sortHeader('id');

      expect(TDD.rows.first.data.id).to.equal(8);
      expect(spy.callCount).to.equal(2);
      expect(spy.firstCall.lastArg).to.eql({
        detail: {
          key: 'id',
          direction: 'descending',
        },
        cancelable: true,
      });
    });
  });

  describe('API', () => {
    it('Default', async () => {
      await TDD.sort({ key: 'id', direction: 'descending' });
      expect(TDD.rows.first.data.id).to.equal(8);
    });

    it('Sort works on non-sortable columns', async () => {
      await TDD.updateColumns({ field: 'id', sortable: false });
      await TDD.sort({ key: 'id', direction: 'descending' });

      expect(TDD.rows.first.data.id).to.equal(8);
    });

    it('Config object', async () => {
      await TDD.sort({ key: 'importance', direction: 'descending', comparer: importanceComparer });
      expect(TDD.rows.first.data.importance).to.equal('high');

      await TDD.sort({ key: 'importance', direction: 'ascending', comparer: importanceComparer });
      expect(TDD.rows.first.data.importance).to.equal('low');
    });

    it('Multiple expressions', async () => {
      await TDD.sort([
        {
          key: 'importance',
          direction: 'ascending',
          comparer: importanceComparer,
        },
        {
          key: 'active',
          direction: 'ascending',
        },
      ]);

      expect(TDD.rows.first.data.importance).to.equal('low');
      TDD.columnIsSorted('importance');
      TDD.columnIsSorted('active');
    });

    it('Expressions with direction `none`', async () => {
      await TDD.sort([
        {
          key: 'importance',
          direction: 'ascending',
          comparer: importanceComparer,
        },
        {
          key: 'active',
          direction: 'ascending',
        },
      ]);

      expect(TDD.rows.first.data.importance).to.equal('low');
      TDD.columnIsSorted('importance');
      TDD.columnIsSorted('active');

      await TDD.sort({ key: 'active', direction: 'none' });
      TDD.columnIsSorted('importance');
      TDD.columnIsNotSorted('active');
      expect(TDD.grid.sortingExpressions).lengthOf(1);

      await TDD.clearSort();
      await TDD.sort({ key: 'importance', direction: 'none', comparer: importanceComparer });

      TDD.columnIsNotSorted('importance');
      expect(TDD.grid.sortingExpressions).to.be.empty;
    });

    it('API clear state', async () => {
      await TDD.sort({ key: 'importance', direction: 'descending', comparer: importanceComparer });
      expect(TDD.rows.first.data.importance).to.equal('high');
      TDD.columnIsSorted('importance');

      await TDD.clearSort();
      TDD.columnIsNotSorted('importance');
    });

    it('API clear state (by key)', async () => {
      await TDD.sort([
        { key: 'importance', direction: 'descending', comparer: importanceComparer },
        { key: 'name', direction: 'ascending' },
      ]);
      expect(TDD.grid.sortingExpressions).lengthOf(2);

      await TDD.clearSort('importance');
      expect(TDD.grid.sortingExpressions).lengthOf(1);
    });
  });
});
