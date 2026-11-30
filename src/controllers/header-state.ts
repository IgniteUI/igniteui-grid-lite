import { ContextProvider } from '@lit/context';
import type { ReactiveControllerHost } from 'lit';
import type IgcGridLiteHeader from '../components/header.js';
import { HEADER_STATE_CONTEXT } from '../internal/context.js';
import type { ColumnConfiguration, GridLiteSortingOptions, Keys } from '../internal/types.js';
import type { ResolvedSort } from '../operations/sort/types.js';

/** What headers read and do. A new object only when a value changes. See `header-state.spec.md`. */
export interface HeaderState<T extends object> {
  /** Applied sorts, in multi-sort order. */
  readonly sorting: ReadonlyArray<Pick<ResolvedSort<T>, 'key' | 'direction'>>;
  readonly sortMode: GridLiteSortingOptions['mode'];
  /** A column resize is in progress. */
  readonly resizing: boolean;
  /** The column whose filter editor is open, if any. */
  readonly filtering?: Keys<T>;
  /** Stable across views. */
  readonly actions: HeaderActions<T>;
}

export interface HeaderActions<T extends object> {
  sort(column: ColumnConfiguration<T>): void;
  /** Moves the open filter editor to `column`. */
  editFilter(column?: ColumnConfiguration<T>): void;
  resizeStart(header: IgcGridLiteHeader<T>): void;
  resize(column: ColumnConfiguration<T>, width: number, offset: number): void;
  resizeStop(): void;
  autosize(column: ColumnConfiguration<T>, header: IgcGridLiteHeader<T>): void;
}

/** The values a view carries. */
export type HeaderValues<T extends object> = Omit<HeaderState<T>, 'actions'>;

/** Provides `HeaderState` to the headers and the header row. */
export class HeaderStateProvider<T extends object> {
  readonly #provider: ContextProvider<typeof HEADER_STATE_CONTEXT>;
  readonly #actions: HeaderActions<T>;

  constructor(host: ReactiveControllerHost & HTMLElement, actions: HeaderActions<T>) {
    this.#actions = actions;
    this.#provider = new ContextProvider(host, {
      context: HEADER_STATE_CONTEXT,
      initialValue: { sorting: [], sortMode: 'multiple', resizing: false, actions },
    });
  }

  /** Provides a new view when a value differs from the current one. */
  public sync(values: HeaderValues<T>): void {
    if (sameValues(this.#provider.value, values)) {
      return;
    }

    this.#provider.setValue({ ...values, actions: this.#actions });
  }
}

function sameValues<T extends object>(a: HeaderValues<T>, b: HeaderValues<T>): boolean {
  return (
    a.sorting === b.sorting &&
    a.sortMode === b.sortMode &&
    a.resizing === b.resizing &&
    a.filtering === b.filtering
  );
}
