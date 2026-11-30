import { css, html, LitElement } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import type { IgcGridLiteEventMap, SortingDirection } from '../../src/index.js';
import { toJson } from './json-view.js';

type GridEvent = keyof IgcGridLiteEventMap;

const GRID_EVENTS = ['sorting', 'sorted', 'filtering', 'filtered'] satisfies GridEvent[];

const FLIPPED: Record<SortingDirection, SortingDirection> = {
  ascending: 'descending',
  descending: 'ascending',
  none: 'none',
};

/**
 * Visible changes to the cancelable events' detail, for the Mutate switch:
 * a header click sorts the other way; a filter turns case-sensitive.
 */
const MUTATORS: { [K in GridEvent]?: (detail: IgcGridLiteEventMap[K]['detail']) => void } = {
  sorting: (detail) => {
    detail.direction = FLIPPED[detail.direction];
  },
  filtering: (detail) => {
    for (const expression of detail.expressions) {
      expression.caseSensitive = true;
    }
  },
};

const MAX_ENTRIES = 200;

type Note = '' | 'canceled' | 'mutated';

interface Entry {
  id: number;
  time: string;
  name: string;
  detail: string;
  note: Note;
}

/**
 * Logs grid events on the page, newest first, and exercises the cancelable ones:
 * - **Cancel next**: one-shot `preventDefault()`.
 * - **Mutate**: changes the detail, which the grid then commits.
 */
@customElement('demo-event-log')
export class DemoEventLog extends LitElement {
  public static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      min-height: 0;
      --ig-size: 1;
    }

    .bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }

    h3 {
      margin: 0;
      font-size: 0.875rem;
    }

    ol {
      flex: 1;
      overflow: auto;
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: 0.75rem;
    }

    li {
      padding: 0.25rem 0;
      border-bottom: 1px solid var(--ig-gray-300);
    }

    pre {
      margin: 0;
      white-space: pre-wrap;
    }

    .note {
      color: var(--ig-error-500);
    }
  `;

  @state()
  private _entries: Entry[] = [];

  @state()
  private _cancelNext = false;

  @state()
  private _mutate = false;

  private _nextId = 1;

  /** Grid events bubble and are composed; dispatch is synchronous, so changes here apply. */
  private readonly _onEvent = (event: Event) => {
    const { type, detail } = event as CustomEvent;
    const mutator = MUTATORS[type as GridEvent] as ((detail: unknown) => void) | undefined;
    let note: Note = '';

    if (this._mutate && mutator) {
      mutator(detail);
      note = 'mutated';
    }

    if (this._cancelNext && event.cancelable) {
      event.preventDefault();
      this._cancelNext = false;
      note = 'canceled';
    }

    this._add(type, detail, note);
  };

  public override connectedCallback(): void {
    super.connectedCallback();

    for (const name of GRID_EVENTS) {
      document.addEventListener(name, this._onEvent);
    }
  }

  public override disconnectedCallback(): void {
    super.disconnectedCallback();

    for (const name of GRID_EVENTS) {
      document.removeEventListener(name, this._onEvent);
    }
  }

  /** For entries that aren't grid events, e.g. server calls. */
  public log(name: string, detail: unknown): void {
    this._add(name, detail, '');
  }

  private _add(name: string, detail: unknown, note: Note): void {
    // Serialized now: the grid may change the detail later.
    const entry = {
      id: this._nextId++,
      time: new Date().toLocaleTimeString(),
      name,
      detail: toJson(detail),
      note,
    };

    this._entries = [entry, ...this._entries.slice(0, MAX_ENTRIES - 1)];
  }

  protected override render() {
    return html`
      <div class="bar">
        <h3>Events</h3>
        <igc-switch
          .checked=${this._cancelNext}
          @igcChange=${({ detail }: CustomEvent) => {
            this._cancelNext = detail.checked;
          }}
        >
          Cancel next
        </igc-switch>
        <igc-switch
          title="sorting: flip direction; filtering: case-sensitive"
          .checked=${this._mutate}
          @igcChange=${({ detail }: CustomEvent) => {
            this._mutate = detail.checked;
          }}
        >
          Mutate
        </igc-switch>
        <igc-button variant="flat" @click=${() => (this._entries = [])}>Clear</igc-button>
      </div>
      <ol>
        ${repeat(
          this._entries,
          (entry) => entry.id,
          ({ id, time, name, detail, note }) => html`
            <li>
              <strong>#${id} ${name}</strong> ${time} <span class="note">${note}</span>
              <pre>${detail}</pre>
            </li>
          `
        )}
      </ol>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'demo-event-log': DemoEventLog;
  }
}
