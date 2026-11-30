import { css, html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';

/** Functions print by name: `{ logic: "<fn isEven>" }`. */
export function toJson(value: unknown): string {
  return JSON.stringify(
    value,
    (_, v) => (typeof v === 'function' ? `<fn ${v.name || 'anonymous'}>` : v),
    2
  );
}

@customElement('demo-json-view')
export class DemoJsonView extends LitElement {
  public static override styles = css`
    :host {
      display: block;
    }

    h3 {
      margin: 0 0 0.5rem;
      font-size: 0.875rem;
    }

    pre {
      margin: 0;
      padding: 0.5rem;
      max-height: 16rem;
      overflow: auto;
      font-size: 0.75rem;
      background: var(--ig-gray-100);
      border-radius: 4px;
    }
  `;

  @property()
  public label = '';

  @property({ attribute: false })
  public value: unknown;

  protected override render() {
    return html`
      <h3>${this.label}</h3>
      <pre>${toJson(this.value)}</pre>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'demo-json-view': DemoJsonView;
  }
}
