import { css, html, LitElement } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { SEED, SEED_PARAM } from './data.js';
import { PAGES, pageUrl } from './pages.js';
import {
  type Appearance,
  applyTheme,
  loadAppearance,
  SIZES,
  type Size,
  saveAppearance,
  THEMES,
} from './theme.js';

const MAX_SEED = 100_000;

/**
 * Frame for every demo page.
 *
 * ```
 * ┌──────────────────────────────────────────────────────────┐
 * │ Grid Lite · Overview Sorting ...   seed · theme · size   │
 * ├──────────────────────────────────────────────────────────┤
 * │ <slot name="controls">                     page knobs    │
 * ├──────────────────────────────────────────────────────────┤
 * │ <slot>                                     grid, panels  │
 * └──────────────────────────────────────────────────────────┘
 * ```
 */
@customElement('demo-shell')
export class DemoShell extends LitElement {
  public static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      box-sizing: border-box;
      height: 100%;
      padding: 1rem;
    }

    header,
    nav,
    .appearance,
    ::slotted([slot='controls']) {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 1rem;
    }

    header,
    ::slotted([slot='controls']) {
      --ig-size: 1;
    }

    h1 {
      margin: 0;
      font-size: 1.25rem;
    }

    nav a {
      color: inherit;
      text-decoration: none;
    }

    nav a[aria-current='page'] {
      font-weight: 700;
      text-decoration: underline;
    }

    .appearance {
      margin-inline-start: auto;
    }

    main {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
    }

    main ::slotted(*) {
      flex: 1;
      min-height: 0;
    }
  `;

  @state()
  private _appearance: Appearance = loadAppearance();

  public override connectedCallback(): void {
    super.connectedCallback();
    this._change({});
  }

  private _change(patch: Partial<Appearance>): void {
    this._appearance = { ...this._appearance, ...patch };
    saveAppearance(this._appearance);

    this.style.setProperty('--ig-size', String(SIZES[this._appearance.size]));
    applyTheme(this._appearance);
  }

  /** A reload, so the URL shares the new rows. */
  private _reseed(): void {
    const url = new URL(location.href);
    url.searchParams.set(SEED_PARAM, String(1 + Math.floor(Math.random() * MAX_SEED)));
    location.assign(url);
  }

  private _renderNav() {
    const current = location.pathname.split('/').pop();
    const page = PAGES.find(({ href }) => href === current);

    return html`
      <h1>${page?.title ?? 'Demos'}</h1>
      <nav>
        <a href=${pageUrl('index.html')}><strong>Grid Lite</strong></a>
        ${PAGES.map(
          ({ href, title }) => html`
            <a href=${pageUrl(href)} aria-current=${current === href ? 'page' : 'false'}>
              ${title}
            </a>
          `
        )}
      </nav>
    `;
  }

  private _renderAppearance() {
    const { theme, variant, size } = this._appearance;

    return html`
      <div class="appearance">
        <igc-button variant="flat" title="Reload with a random seed" @click=${this._reseed}>
          Seed ${SEED}
        </igc-button>
        <igc-select
          outlined
          aria-label="Theme"
          value=${theme}
          @igcChange=${({ detail }: CustomEvent) => this._change({ theme: detail.value })}
        >
          ${THEMES.map((name) => html`<igc-select-item value=${name}>${name}</igc-select-item>`)}
        </igc-select>
        <igc-button-group selection="single-required">
          ${Object.keys(SIZES).map(
            (name) => html`
              <igc-toggle-button
                value=${name}
                ?selected=${name === size}
                @click=${() => this._change({ size: name as Size })}
              >
                ${name}
              </igc-toggle-button>
            `
          )}
        </igc-button-group>
        <igc-switch
          ?checked=${variant === 'dark'}
          @igcChange=${({ detail }: CustomEvent) =>
            this._change({ variant: detail.checked ? 'dark' : 'light' })}
        >
          Dark
        </igc-switch>
      </div>
    `;
  }

  protected override render() {
    return html`
      <header>${this._renderNav()} ${this._renderAppearance()}</header>
      <slot name="controls"></slot>
      <main><slot></slot></main>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'demo-shell': DemoShell;
  }
}
