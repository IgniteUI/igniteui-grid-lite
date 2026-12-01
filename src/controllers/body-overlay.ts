import { IgcCircularProgressComponent } from 'igniteui-webcomponents';
import { html, nothing, type TemplateResult } from 'lit';
import { headerRowsFor } from '../internal/a11y.js';
import { addStates } from '../internal/states.js';
import type { ColumnConfiguration } from '../internal/types.js';
import { visibleColumns } from '../internal/utils.js';
import type { LoadState } from './loading.js';

/** What covers the body, by priority. */
type Overlay = 'none' | 'loading' | 'empty' | 'no-matches';

type OverlayState = Exclude<Overlay, 'none'>;

/** Overlays with a message row. */
type Message = Exclude<OverlayState, 'loading'>;

/** ARIA: `aria-colspan` is at least 1. */
const MIN_COLSPAN = 1;

/** The message row is the first row after the headers. */
const MESSAGE_ROW_OFFSET = 1;

// `no-matches` falls back to the `empty` content, then to its own text.
const MESSAGES: Record<Message, TemplateResult> = {
  empty: html`<slot name="empty">No records</slot>`,
  'no-matches': html`<slot name="no-matches"><slot name="empty">No matching records</slot></slot>`,
};

/** The shown view's record count, the filters that produced it, and the load state. */
interface OverlayInput {
  records: number;
  filters: ReadonlyArray<unknown>;
  load: LoadState;
}

/** A click on the scrim keeps focus in the body: arrow keys keep working. */
const keepFocus = (event: Event) => event.preventDefault();

function overlayFor({ records, filters, load }: OverlayInput): Overlay {
  if (load === 'loading') {
    return 'loading';
  }

  if (records > 0) {
    return 'none';
  }

  // No rows to keep: a remote run shows at once, not a message first.
  if (load === 'pending') {
    return 'loading';
  }

  return filters.length > 0 ? 'no-matches' : 'empty';
}

/** Covers the body while loading, or shows why it has no rows. See `body-overlay.spec.md`. */
class BodyOverlayController {
  readonly #states: ReturnType<typeof addStates<OverlayState>>;
  #overlay: Overlay = 'none';

  constructor(host: HTMLElement) {
    this.#states = addStates(host);
  }

  /** The message row counts as one ARIA row in place of the data rows. */
  public get ariaRows(): number {
    return Object.hasOwn(MESSAGES, this.#overlay) ? 1 : 0;
  }

  /** `aria-busy` of the host. */
  public get ariaBusy(): 'true' | null {
    return this.#overlay === 'loading' ? 'true' : null;
  }

  /** Sets the overlay and the host states. Call once per host update. */
  public sync(input: OverlayInput): void {
    this.#overlay = overlayFor(input);
    this.#states.set({
      loading: this.#overlay === 'loading',
      empty: this.#overlay === 'empty',
      'no-matches': this.#overlay === 'no-matches',
    });
  }

  /** The scrim, the message row, or nothing. */
  public render<T extends object>(
    columns: ColumnConfiguration<T>[]
  ): TemplateResult | typeof nothing {
    if (this.#overlay === 'none') {
      return nothing;
    }

    if (this.#overlay === 'loading') {
      return this.#renderLoading();
    }

    return this.#renderMessage(this.#overlay, columns);
  }

  /** A scrim over the rows. Hidden from ARIA: the grid's `aria-busy` tells. */
  #renderLoading(): TemplateResult {
    // Registered on first use: only this overlay shows it.
    IgcCircularProgressComponent.register();

    return html`
      <div part="loading" aria-hidden="true" @mousedown=${keepFocus}>
        <slot name="loading"><igc-circular-progress indeterminate></igc-circular-progress></slot>
      </div>
    `;
  }

  /** A grid owns rows only: row > full-width cell > live region. */
  #renderMessage<T extends object>(
    message: Message,
    columns: ColumnConfiguration<T>[]
  ): TemplateResult {
    const rowIndex = headerRowsFor(columns) + MESSAGE_ROW_OFFSET;
    const colSpan = Math.max(visibleColumns(columns).length, MIN_COLSPAN);

    return html`
      <div part="empty" role="row" aria-rowindex=${rowIndex}>
        <div role="gridcell" aria-colspan=${colSpan}>
          <div role="status">${MESSAGES[message]}</div>
        </div>
      </div>
    `;
  }
}

/** Returns the body overlay of `host`. */
export function addBodyOverlay(host: HTMLElement): BodyOverlayController {
  return new BodyOverlayController(host);
}
