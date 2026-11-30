import { ContextProvider } from '@lit/context';
import type { ReactiveControllerHost } from 'lit';
import type IgcGridLiteHeader from '../components/header.js';
import { DEFAULT_SORT_MODE } from '../internal/constants.js';
import { HEADER_STATE_CONTEXT } from '../internal/context.js';
import type { ColumnConfiguration, GridLiteSortingOptions, Keys } from '../internal/types.js';
import type { ResolvedSort } from '../operations/sort/types.js';
import type { StateController } from './state.js';

/** What headers read and do. See `header-state.spec.md`. */
export interface HeaderState<T extends object> {
  /** Applied sorts, in multi-sort order. */
  readonly sorting: ReadonlyArray<Pick<ResolvedSort<T>, 'key' | 'direction'>>;
  readonly sortMode: GridLiteSortingOptions['mode'];
  /** A column resize is in progress. */
  readonly resizing: boolean;
  /** The column whose filter editor is open, if any. */
  readonly filterEditor?: Keys<T>;
  readonly actions: HeaderActions<T>;
}

/** What a header can do. Each action forwards to a grid controller. */
export interface HeaderActions<T extends object> {
  sort(column: ColumnConfiguration<T>): void;
  /** Moves the open filter editor to `column`. */
  editFilter(column?: ColumnConfiguration<T>): void;
  resizeStart(header: IgcGridLiteHeader<T>): void;
  resize(column: ColumnConfiguration<T>, width: number, offset: number): void;
  resizeStop(): void;
  autosize(column: ColumnConfiguration<T>, header: IgcGridLiteHeader<T>): void;
}

/** The header state without its actions. */
export type HeaderValues<T extends object> = Omit<HeaderState<T>, 'actions'>;

/** No sort, resize or open filter editor. */
export const IDLE_HEADER: HeaderValues<any> = Object.freeze({
  sorting: [],
  sortMode: DEFAULT_SORT_MODE,
  resizing: false,
});

/** Binds the header actions to the grid's controllers. */
export function headerActions<T extends object>(state: StateController<T>): HeaderActions<T> {
  const { sorting, filterEditor, resizing } = state;

  return {
    sort: (column) => sorting.sortFromHeaderClick(column),
    editFilter: (column) => filterEditor.move(column?.field),
    resizeStart: (header) => resizing.start(header),
    resize: (column, width, offset) => resizing.resize(column, width, offset),
    resizeStop: () => resizing.stop(),
    autosize: (column, header) => resizing.autosize(column, header),
  };
}

/** Provides `HeaderState` to the headers and the header row. */
export class HeaderStateProvider<T extends object> {
  readonly #provider: ContextProvider<typeof HEADER_STATE_CONTEXT>;

  constructor(host: ReactiveControllerHost & HTMLElement, actions: HeaderActions<T>) {
    this.#provider = new ContextProvider(host, {
      context: HEADER_STATE_CONTEXT,
      initialValue: { ...IDLE_HEADER, actions },
    });
  }

  /** New state only when a value changed. */
  public sync(values: HeaderValues<T>): void {
    if (sameValues(this.#provider.value, values)) {
      return;
    }

    this.#provider.setValue({ ...values, actions: this.#provider.value.actions });
  }
}

/** By identity: `sorting` stays the same object until sorting changes. */
function sameValues<T extends object>(a: HeaderValues<T>, b: HeaderValues<T>): boolean {
  return (
    a.sorting === b.sorting &&
    a.sortMode === b.sortMode &&
    a.resizing === b.resizing &&
    a.filterEditor === b.filterEditor
  );
}
