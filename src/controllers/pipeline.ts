import type { IgcGridLite } from '../components/grid.js';
import { filterRecords } from '../operations/filter.js';
import { sortRecords } from '../operations/sort.js';
import type { Query } from './model.js';

/** The steps in run order. */
const STEPS = ['filter', 'sort'] as const;

/** Each step's built-in, replaced by its hook when configured. */
const BUILT_IN = {
  filter: <T>(data: T[], query: Query<T>) => filterRecords(data, query.filtering),
  sort: <T>(data: T[], query: Query<T>) => sortRecords(data, query.sorting),
};

/** Turns the data and the query into the view. See `pipeline.spec.md`. */
export class DataPipeline<T extends object> {
  readonly #grid: IgcGridLite<T>;
  readonly #onView: (view: T[], query: Query<T>) => void;

  /** The last run's inputs. */
  #data?: T[];
  #query?: Query<T>;

  /** Never rejects. */
  #latest: Promise<void> = Promise.resolve();

  constructor(grid: IgcGridLite<T>, onView: (view: T[], query: Query<T>) => void) {
    this.#grid = grid;
    this.#onView = onView;
  }

  /** Resolves once the latest run, even one started meanwhile, has handed over or failed. */
  public get settled(): Promise<void> {
    const run = this.#latest;
    return run.then(() => (run === this.#latest ? undefined : this.settled));
  }

  /** Skipped when `data` and `query` are the last run's objects. */
  public run(data: T[], query: Query<T>): void {
    if (data === this.#data && query === this.#query) {
      return;
    }

    this.#data = data;
    this.#query = query;

    // Only the latest run hands over its view.
    const run: Promise<void> = this.#viewFor([...data], query).then(
      (view) => {
        if (run === this.#latest) {
          this.#onView(view, query);
        }
      },
      // biome-ignore lint/suspicious/noConsole: hooks are user code; a swallowed error hides bugs
      (error) => console.error(error)
    );

    this.#latest = run;
  }

  async #viewFor(data: T[], query: Query<T>): Promise<T[]> {
    const grid = this.#grid;
    const hooks = grid.dataPipelineConfiguration ?? {};
    let view = data;

    for (const type of STEPS) {
      const hook = hooks[type];
      view = hook ? await hook({ data: view, grid, type }) : BUILT_IN[type](view, query);
    }

    return view;
  }
}
