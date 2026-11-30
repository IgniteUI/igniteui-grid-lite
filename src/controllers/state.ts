import type { ColumnConfiguration, GridHost } from '../internal/types.js';
import { ActiveCell } from './active-cell.js';
import type { GridDOMController } from './dom.js';
import { FilterController } from './filter.js';
import { FilterEditor } from './filter-editor.js';
import { GridModel } from './model.js';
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
  public readonly host: GridHost<T>;
  public readonly model: GridModel<T>;

  public readonly sorting: SortController<T>;
  public readonly filterEditor: FilterEditor<T>;
  public readonly activeCell: ActiveCell<T>;
  public readonly resizing: ResizeController<T>;

  public get columns(): ColumnConfiguration<T>[] {
    return this.model.columns;
  }

  constructor(host: GridHost<T>, dom: GridDOMController<T>) {
    this.host = host;
    // The pipeline skips an unchanged query.
    this.model = new GridModel<T>(() => host.requestUpdate());

    this.sorting = new SortController(this);
    const filtering = new FilterController(this);
    this.filterEditor = new FilterEditor(this.model, filtering, () => host.requestUpdate());
    this.activeCell = new ActiveCell(host, this.model, dom);
    this.resizing = new ResizeController(this, dom);
  }
}

function createStateController<T extends object>(
  host: GridHost<T>,
  dom: GridDOMController<T>
): StateController<T> {
  return new StateController<T>(host, dom);
}

export type { StateController };
export { createStateController };
