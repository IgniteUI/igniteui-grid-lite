import { html, nothing, type TemplateResult } from 'lit';
import { headerRowsFor } from '../internal/a11y.js';
import { addStates } from '../internal/states.js';
import type { ColumnConfiguration } from '../internal/types.js';
import { visibleColumns } from '../internal/utils.js';

/** What covers the body. */
type Overlay = 'none' | 'empty' | 'no-matches';

type OverlayState = Exclude<Overlay, 'none'>;

/** ARIA: `aria-colspan` is at least 1. */
const MIN_COLSPAN = 1;

/** The message row is the first row after the headers. */
const MESSAGE_ROW_OFFSET = 1;

// `no-matches` falls back to the `empty` content, then to its own text.
const MESSAGES: Record<OverlayState, TemplateResult> = {
  empty: html`<slot name="empty">No records</slot>`,
  'no-matches': html`<slot name="no-matches"><slot name="empty">No matching records</slot></slot>`,
};

/** The shown view: its record count, and the filters that produced it. */
interface ShownView {
  records: number;
  filters: ReadonlyArray<unknown>;
}

function overlayFor({ records, filters }: ShownView): Overlay {
  if (records > 0) {
    return 'none';
  }

  return filters.length > 0 ? 'no-matches' : 'empty';
}

/** Shows why the body has no rows. See `body-overlay.spec.md`. */
class BodyOverlayController {
  readonly #states: ReturnType<typeof addStates<OverlayState>>;
  #overlay: Overlay = 'none';

  constructor(host: HTMLElement) {
    this.#states = addStates(host);
  }

  /** The message row counts as one ARIA row in place of the data rows. */
  public get ariaRows(): number {
    return this.#overlay === 'none' ? 0 : 1;
  }

  /** Sets the overlay and the host states. Call once per host update. */
  public sync(view: ShownView): void {
    this.#overlay = overlayFor(view);
    this.#states.set({
      empty: this.#overlay === 'empty',
      'no-matches': this.#overlay === 'no-matches',
    });
  }

  /** Message row. A grid owns rows only: row > full-width cell > live region. */
  public render<T extends object>(
    columns: ColumnConfiguration<T>[]
  ): TemplateResult | typeof nothing {
    if (this.#overlay === 'none') {
      return nothing;
    }

    const rowIndex = headerRowsFor(columns) + MESSAGE_ROW_OFFSET;
    const colSpan = Math.max(visibleColumns(columns).length, MIN_COLSPAN);

    return html`
      <div part="empty" role="row" aria-rowindex=${rowIndex}>
        <div role="gridcell" aria-colspan=${colSpan}>
          <div role="status">${MESSAGES[this.#overlay]}</div>
        </div>
      </div>
    `;
  }
}

/** Returns the body overlay of `host`. */
export function addBodyOverlay(host: HTMLElement): BodyOverlayController {
  return new BodyOverlayController(host);
}
