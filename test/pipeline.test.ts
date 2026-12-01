import { aTimeout, expect } from '@open-wc/testing';
import sinon from 'sinon';
import type { IgcGridLite } from '../src/components/grid.js';
import { GridModel } from '../src/controllers/model.js';
import { DataPipeline, type PipelineActivity } from '../src/controllers/pipeline.js';
import type { DataPipelineConfiguration, DataPipelineParams } from '../src/internal/types.js';
import { deferredHook, type HookCall } from './utils/pipeline-hooks.js';

type Item = { id: number; name: string };

const items: Item[] = [
  { id: 1, name: 'ab' },
  { id: 2, name: 'b' },
  { id: 3, name: 'a' },
];

const ids = (view: Item[]) => view.map((item) => item.id);

const FAILURE = 'pipeline failure';

function passThrough() {
  return sinon.spy(({ data }: DataPipelineParams<Item>) => data);
}

function setup(hooks?: DataPipelineConfiguration<Item>) {
  // The pipeline reads only the hooks off the grid.
  const grid = { dataPipelineConfiguration: hooks } as IgcGridLite<Item>;
  const views: Item[][] = [];
  const activities: PipelineActivity[] = [];
  const pipeline = new DataPipeline<Item>(
    grid,
    (view) => views.push(view),
    (activity) => activities.push(activity)
  );
  const model = new GridModel<Item>(() => {});

  model.setColumns([{ field: 'id', dataType: 'number' }, { field: 'name' }]);

  return { grid, pipeline, model, views, activities };
}

describe('DataPipeline', () => {
  afterEach(() => sinon.restore());

  describe('Built-in steps', () => {
    it('applies the filter and the sort', async () => {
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
      const calls: HookCall<Item>[] = [];
      const { pipeline, model, views } = setup({ sort: deferredHook(calls) });

      pipeline.run(items, model.query);
      pipeline.run([...items], model.query);

      calls[1].resolve([items[1]]);
      calls[0].resolve([items[0]]);
      await pipeline.settled;

      expect(views.map(ids)).to.eql([[2]]);
    });

    it('settled waits for a run started meanwhile', async () => {
      const calls: HookCall<Item>[] = [];
      const { pipeline, model, views } = setup({ sort: deferredHook(calls) });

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
    const failures: [string, () => Promise<Item[]>][] = [
      ['rejected', () => Promise.reject(new Error(FAILURE))],
      [
        'throwing',
        () => {
          throw new Error(FAILURE);
        },
      ],
    ];

    for (const [kind, fail] of failures) {
      it(`a ${kind} hook keeps the previous view and logs the error`, async () => {
        const error = sinon.stub(console, 'error');
        let failing = false;
        const { pipeline, model, views } = setup({
          sort: ({ data }) => (failing ? fail() : data),
        });

        pipeline.run(items, model.query);
        await pipeline.settled;

        failing = true;
        pipeline.run([...items], model.query);
        await pipeline.settled;

        expect(views.map(ids)).to.eql([[1, 2, 3]]);
        expect(error.firstCall.firstArg.message).to.equal(FAILURE);
      });

      it(`a ${kind} hook ends the busy activity`, async () => {
        sinon.stub(console, 'error');
        const { pipeline, model, activities } = setup({ sort: fail });

        pipeline.run(items, model.query);
        await pipeline.settled;

        expect(activities).to.eql(['busy', 'idle']);
      });
    }
  });

  describe('Activity', () => {
    it('is busy while the latest run waits on a hook', async () => {
      const calls: HookCall<Item>[] = [];
      const { pipeline, model, activities } = setup({ filter: deferredHook(calls) });

      pipeline.run(items, model.query);
      await aTimeout(0);
      expect(activities).to.eql(['busy']);

      calls[0].resolve(items);
      await pipeline.settled;
      expect(activities).to.eql(['busy', 'idle']);
    });

    it('stays busy until the latest of overlapping runs settles', async () => {
      const calls: HookCall<Item>[] = [];
      const { pipeline, model, activities } = setup({ filter: deferredHook(calls) });

      pipeline.run(items, model.query);
      pipeline.run([...items], model.query);
      await aTimeout(0);

      calls[0].resolve(items);
      await aTimeout(0);
      expect(activities).to.eql(['busy']);

      calls[1].resolve(items);
      await pipeline.settled;
      expect(activities).to.eql(['busy', 'idle']);
    });

    it('stays idle without hooks', async () => {
      const { pipeline, model, activities } = setup();

      pipeline.run(items, model.query);
      await pipeline.settled;

      expect(activities).to.be.empty;
    });
  });
});
