import { aTimeout, expect } from '@open-wc/testing';
import sinon from 'sinon';
import type { IgcGridLite } from '../src/components/grid.js';
import { GridModel } from '../src/controllers/model.js';
import { DataPipeline } from '../src/controllers/pipeline.js';
import type {
  DataPipelineConfiguration,
  DataPipelineHook,
  DataPipelineParams,
} from '../src/internal/types.js';

type Item = { id: number; name: string };

/** A pending hook call. */
type Call = { data: Item[]; resolve: (view: Item[]) => void };

const items: Item[] = [
  { id: 1, name: 'ab' },
  { id: 2, name: 'b' },
  { id: 3, name: 'a' },
];

const ids = (view: Item[]) => view.map((item) => item.id);

/** A hook whose calls the test resolves, in any order. */
function deferred(calls: Call[]): DataPipelineHook<Item> {
  return ({ data }) => new Promise((resolve) => calls.push({ data, resolve }));
}

function passThrough() {
  return sinon.spy(({ data }: DataPipelineParams<Item>) => data);
}

function setup(hooks?: DataPipelineConfiguration<Item>) {
  // The pipeline reads only the hooks off the grid.
  const grid = { dataPipelineConfiguration: hooks } as IgcGridLite<Item>;
  const views: Item[][] = [];
  const pipeline = new DataPipeline<Item>(grid, (view) => views.push(view));
  const model = new GridModel<Item>(() => {});

  model.setColumns([{ field: 'id', dataType: 'number' }, { field: 'name' }]);

  return { grid, pipeline, model, views };
}

describe('DataPipeline', () => {
  afterEach(() => sinon.restore());

  describe('Built-in steps', () => {
    it('filters, then sorts', async () => {
      const { pipeline, model, views } = setup();
      model.filter([{ key: 'name', condition: 'contains', searchTerm: 'a' }], 'replace');
      model.sort([{ key: 'id', direction: 'descending' }], 'replace');

      pipeline.run(items, model.query);
      await pipeline.settled;

      expect(views.map(ids)).to.eql([[3, 1]]);
    });

    it('never hands over the data array itself', async () => {
      const { pipeline, model, views } = setup();

      pipeline.run(items, model.query);
      await pipeline.settled;

      expect(ids(views[0])).to.eql([1, 2, 3]);
      expect(views[0]).not.to.equal(items);
    });
  });

  describe('Runs', () => {
    it('skips a run when the data and the query are the same objects', async () => {
      const sort = passThrough();
      const { pipeline, model } = setup({ sort });

      pipeline.run(items, model.query);
      pipeline.run(items, model.query);
      await pipeline.settled;

      expect(sort.callCount).to.equal(1);
    });

    it('runs again for new data or a new query', async () => {
      const sort = passThrough();
      const { pipeline, model } = setup({ sort });

      pipeline.run(items, model.query);
      pipeline.run([...items], model.query);
      model.sort([{ key: 'id', direction: 'descending' }], 'replace');
      pipeline.run(items, model.query);
      await pipeline.settled;

      expect(sort.callCount).to.equal(3);
    });
  });

  describe('Hooks', () => {
    it('a hook replaces its built-in step', async () => {
      // The built-in sort would reverse the order.
      const { pipeline, model, views } = setup({ sort: ({ data }) => data });
      model.sort([{ key: 'id', direction: 'descending' }], 'replace');

      pipeline.run(items, model.query);
      await pipeline.settled;

      expect(views.map(ids)).to.eql([[1, 2, 3]]);
    });

    it('the sort hook receives the filtered data', async () => {
      const sort = passThrough();
      const { pipeline, model } = setup({ sort });
      model.filter([{ key: 'name', condition: 'contains', searchTerm: 'a' }], 'replace');

      pipeline.run(items, model.query);
      await pipeline.settled;

      expect(ids(sort.firstCall.firstArg.data)).to.eql([1, 3]);
    });

    it('passes the grid and the step type', async () => {
      const filter = passThrough();
      const sort = passThrough();
      const { grid, pipeline, model } = setup({ filter, sort });

      pipeline.run(items, model.query);
      await pipeline.settled;

      expect(filter.firstCall.firstArg.grid).to.equal(grid);
      expect(filter.firstCall.firstArg.type).to.equal('filter');
      expect(sort.firstCall.firstArg.type).to.equal('sort');
    });

    it('a hook gets a copy of the data', async () => {
      const { pipeline, model } = setup({ sort: ({ data }) => data.reverse() });
      const data = [...items];

      pipeline.run(data, model.query);
      await pipeline.settled;

      expect(ids(data)).to.eql([1, 2, 3]);
    });
  });

  describe('Latest run wins', () => {
    it('applies the latest result when results arrive out of order', async () => {
      const calls: Call[] = [];
      const { pipeline, model, views } = setup({ sort: deferred(calls) });

      pipeline.run(items, model.query);
      pipeline.run([...items], model.query);

      calls[1].resolve([items[1]]);
      calls[0].resolve([items[0]]);
      await pipeline.settled;

      expect(views.map(ids)).to.eql([[2]]);
    });

    it('settled waits for a run started meanwhile', async () => {
      const calls: Call[] = [];
      const { pipeline, model, views } = setup({ sort: deferred(calls) });

      pipeline.run(items, model.query);
      const viewOnSettled = pipeline.settled.then(() => views.map(ids));
      pipeline.run([...items], model.query);

      // The replaced run settles first and hands over nothing.
      calls[0].resolve([items[0]]);
      await aTimeout(0);
      calls[1].resolve([items[1]]);

      expect(await viewOnSettled).to.eql([[2]]);
    });
  });

  describe('Failures', () => {
    it('a rejected hook keeps the previous view and logs the error', async () => {
      const error = sinon.stub(console, 'error');
      const { pipeline, model, views } = setup({
        sort: () => Promise.reject(new Error('pipeline failure')),
      });

      pipeline.run(items, model.query);
      await pipeline.settled;

      expect(views).to.be.empty;
      expect(error.firstCall.firstArg.message).to.equal('pipeline failure');
    });

    it('a throwing hook keeps the previous view and logs the error', async () => {
      const error = sinon.stub(console, 'error');
      const { pipeline, model, views } = setup({
        filter: () => {
          throw new Error('pipeline failure');
        },
      });

      pipeline.run(items, model.query);
      await pipeline.settled;

      expect(views).to.be.empty;
      expect(error.firstCall.firstArg.message).to.equal('pipeline failure');
    });
  });
});
