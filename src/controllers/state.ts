import { PIPELINE } from '../internal/constants.js';
import type { ActiveNode, ColumnConfiguration, GridHost } from '../internal/types.js';
import type { GridDOMController } from './dom.js';
import { FilterController } from './filter.js';
import { GridModel, type ModelChange } from './model.js';
import { NavigationController } from './navigation.js';
import { ResizeController } from './resize.js';
import { SortController } from './sort.js';

/**
 * Owns the grid model and the controllers for its data operations.
 *
 * @remarks
 * Not a reactive controller: it has no host lifecycle. All DOM concerns live in
 * {@link GridDOMController}.
 */
class StateController<T extends object> {
  private readonly _observersCallback: () => void;

  public readonly host: GridHost<T>;
  public readonly model: GridModel<T>;

  public readonly sorting: SortController<T>;
  public readonly filtering: FilterController<T>;
  public readonly navigation: NavigationController<T>;
  public readonly resizing: ResizeController<T>;

  public get columns(): ColumnConfiguration<T>[] {
    return this.model.columns;
  }

  /** The currently active node in the grid. */
  public get active(): ActiveNode<T> {
    return this.navigation.active;
  }

  /** Sets the currently active node in the grid. */
  public set active(node: ActiveNode<T>) {
    this.navigation.active = node;
  }

  constructor(host: GridHost<T>, dom: GridDOMController<T>, observersCallback: () => void) {
    this._observersCallback = observersCallback;
    this.host = host;
    this.model = new GridModel<T>((change) => this.#modelChanged(change));

    this.sorting = new SortController(this);
    this.filtering = new FilterController(this, dom);
    this.navigation = new NavigationController(this, dom);
    this.resizing = new ResizeController(this, dom);
  }

  /** Pings the state consumers (headers, header row, filter row). Call at mutation points only. */
  public updateObservers(): void {
    this._observersCallback();
  }

  /** Every change re-renders. A query change also re-runs the data pipeline. */
  #modelChanged(change: ModelChange): void {
    this.updateObservers();
    this.host.requestUpdate(change === 'query' ? PIPELINE : undefined);
  }
}

function createStateController<T extends object>(
  host: GridHost<T>,
  dom: GridDOMController<T>,
  observersCallback: () => void
): StateController<T> {
  return new StateController<T>(host, dom, observersCallback);
}

export type { StateController };
export { createStateController };
