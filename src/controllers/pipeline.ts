import type { IgcGridLite } from '../components/grid.js';
import { filterRecords } from '../operations/filter.js';
import { sortRecords } from '../operations/sort.js';
import type { Query } from './model.js';

/** Turns the data and the query into the view. See `pipeline.spec.md`. */
export class DataPipeline<T extends object> {
  readonly #grid: IgcGridLite<T>;
  readonly #onView: (view: T[]) => void;

  /** The inputs of the last run. */
  #data?: T[];
  #query?: Query<T>;

  /** The latest run. Never rejects. */
  #task: Promise<void> = Promise.resolve();

  constructor(grid: IgcGridLite<T>, onView: (view: T[]) => void) {
    this.#grid = grid;
    this.#onView = onView;
  }

  /** Resolves once the latest run has handed over its view, or failed. */
  public get settled(): Promise<void> {
    return this.#settle();
  }

  /** Starts a run, unless `data` and `query` are the same objects as in the last run. */
  public run(data: T[], query: Query<T>): void {
    if (data === this.#data && query === this.#query) {
      return;
    }

    this.#data = data;
    this.#query = query;

    // Latest wins: a run replaced while in flight drops its view.
    const task: Promise<void> = this.#process([...data], query).then(
      (view) => {
        if (task === this.#task) {
          this.#onView(view);
        }
      },
      // A failed run keeps the previous view. Hooks are user code: hiding their errors hides bugs.
      // biome-ignore lint/suspicious/noConsole: see above
      (error) => console.error(error)
    );

    this.#task = task;
  }

  /** Filter, then sort. A configured hook replaces its built-in step. */
  async #process(data: T[], query: Query<T>): Promise<T[]> {
    const grid = this.#grid;
    const { filter, sort } = grid.dataPipelineConfiguration ?? {};

    const filtered = filter
      ? await filter({ data, grid, type: 'filter' })
      : filterRecords(data, query.filtering);

    return sort
      ? await sort({ data: filtered, grid, type: 'sort' })
      : sortRecords(filtered, query.sorting);
  }

  /** Waits through runs started meanwhile: a replaced run hands over nothing. */
  async #settle(): Promise<void> {
    let task: Promise<void>;

    do {
      task = this.#task;
      await task;
    } while (task !== this.#task);
  }
}
