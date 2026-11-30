import { fixture, html } from '@open-wc/testing';
import { LitElement } from 'lit';
import sinon from 'sinon';
import {
  type HeaderActions,
  HeaderStateProvider,
  type HeaderValues,
} from '../../src/controllers/header-state.js';
import { registerComponent } from '../../src/internal/register.js';

/** Stands in for the grid: provides the header view, with spy actions. */
export class HeaderStateHost<T extends object> extends LitElement {
  public static readonly tagName = 'test-header-state-host';

  public static register(): void {
    registerComponent(HeaderStateHost);
  }

  public readonly actions = {
    sort: sinon.spy(),
    editFilter: sinon.spy(),
    resizeStart: sinon.spy(),
    resize: sinon.spy(),
    resizeStop: sinon.spy(),
    autosize: sinon.spy(),
  } satisfies HeaderActions<T>;

  public readonly provider = new HeaderStateProvider<T>(this, this.actions);

  protected override render() {
    return html`<slot></slot>`;
  }
}

/** Mounts `child` under a host, then syncs `values`. */
export async function mountUnderHost<T extends object>(
  child: LitElement,
  values: HeaderValues<T>
): Promise<HeaderStateHost<T>> {
  HeaderStateHost.register();

  const host = document.createElement(HeaderStateHost.tagName) as HeaderStateHost<T>;
  host.append(child);
  await fixture(html`${host}`);

  host.provider.sync(values);
  await child.updateComplete;

  return host;
}
