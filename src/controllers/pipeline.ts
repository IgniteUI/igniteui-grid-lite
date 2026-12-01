import type { IgcGridLite } from '../components/grid.js';
import type { DataPipelineConfiguration } from '../internal/types.js';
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

/** `busy` while the latest run waits on a hook. */
export type PipelineActivity = 'busy' | 'idle';

/** What a failed run hands over: nothing, the previous view stays. */
const FAILED = Symbol('failed');

/** Turns the data and the query into the view. See `pipeline.spec.md`. */
export class DataPipeline<T extends object> {
  readonly #grid: IgcGridLite<T>;
  readonly #onView: (view: T[], query: Query<T>) => void;
  readonly #onActivity: (activity: PipelineActivity) => void;

  #activity: PipelineActivity = 'idle';

  /** The last run's inputs. */
  #data?: T[];
  #query?: Query<T>;

  /** Never rejects. */
  #latest: Promise<void> = Promise.resolve();

  constructor(
    grid: IgcGridLite<T>,
    onView: (view: T[], query: Query<T>) => void,
    onActivity: (activity: PipelineActivity) => void
  ) {
    this.#grid = grid;
    this.#onView = onView;
    this.#onActivity = onActivity;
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

    const hooks = this.#grid.dataPipelineConfiguration ?? {};
    this.#setActivity(STEPS.some((step) => hooks[step]) ? 'busy' : 'idle');

    // Only the latest run ends the activity and hands over its view, in one host update.
    const run: Promise<void> = this.#viewFor([...data], query, hooks)
      .catch((error): typeof FAILED => {
        // biome-ignore lint/suspicious/noConsole: hooks are user code; a swallowed error hides bugs
        console.error(error);
        return FAILED;
      })
      .then((view) => {
        if (run !== this.#latest) {
          return;
        }

        this.#setActivity('idle');

        if (view !== FAILED) {
          this.#onView(view, query);
        }
      });

    this.#latest = run;
  }

  /** Reports changes only. */
  #setActivity(activity: PipelineActivity): void {
    if (activity === this.#activity) {
      return;
    }

    this.#activity = activity;
    this.#onActivity(activity);
  }

  async #viewFor(data: T[], query: Query<T>, hooks: DataPipelineConfiguration<T>): Promise<T[]> {
    const grid = this.#grid;
    let view = data;

    for (const type of STEPS) {
      const hook = hooks[type];
      view = hook ? await hook({ data: view, grid, type }) : BUILT_IN[type](view, query);
    }

    return view;
  }
}
