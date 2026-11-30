import { expect, fixture, html } from '@open-wc/testing';
import { LitElement } from 'lit';
import sinon from 'sinon';
import IgcGridLiteHeader from '../src/components/header.js';
import {
  type HeaderActions,
  HeaderStateProvider,
  type HeaderValues,
} from '../src/controllers/header-state.js';
import { ariaOf } from '../src/internal/a11y.js';
import { SORT_ICON_ASCENDING, SORT_ICON_DESCENDING } from '../src/internal/constants.js';
import type { ColumnConfiguration } from '../src/internal/types.js';
import { createColumnConfiguration } from '../src/internal/utils.js';
import HeaderTestFixture from './utils/header-fixture.js';

type Item = { id: number; name: string };

const HOST_TAG = 'test-header-host';

const NAME = createColumnConfiguration<Item>({ field: 'name', sortable: true, resizable: true });

const idle: HeaderValues<Item> = { sorting: [], sortMode: 'multiple', resizing: false };

/** Stands in for the grid: provides the header view. */
class HeaderHost extends LitElement {
  public readonly actions = {
    sort: sinon.spy(),
    editFilter: sinon.spy(),
    resizeStart: sinon.spy(),
    resize: sinon.spy(),
    resizeStop: sinon.spy(),
    autosize: sinon.spy(),
  } satisfies HeaderActions<Item>;

  public readonly provider = new HeaderStateProvider<Item>(this, this.actions);

  protected override render() {
    return html`<slot></slot>`;
  }
}

if (!customElements.get(HOST_TAG)) {
  customElements.define(HOST_TAG, HeaderHost);
}

async function setup(values: HeaderValues<Item>, column: ColumnConfiguration<Item> = NAME) {
  IgcGridLiteHeader.register();

  const host = await fixture<HeaderHost>(
    html`<test-header-host><igc-grid-lite-header .column=${column}></igc-grid-lite-header></test-header-host>`
  );
  const element = host.querySelector<IgcGridLiteHeader<Item>>(IgcGridLiteHeader.tagName)!;

  host.provider.sync(values);
  await element.updateComplete;

  return { host, element, header: new HeaderTestFixture(element) };
}

describe('Header', () => {
  it('shows the sort direction', async () => {
    const { host, element, header } = await setup({
      ...idle,
      sorting: [{ key: 'name', direction: 'ascending' }],
    });
    expect(header.sortIcon.name).to.equal(SORT_ICON_ASCENDING);

    host.provider.sync({ ...idle, sorting: [{ key: 'name', direction: 'descending' }] });
    await element.updateComplete;

    expect(header.sortIcon.name).to.equal(SORT_ICON_DESCENDING);
  });

  it('shows the sort position in multiple mode only', async () => {
    const sorting: HeaderValues<Item>['sorting'] = [
      { key: 'id', direction: 'ascending' },
      { key: 'name', direction: 'ascending' },
    ];
    const { host, element, header } = await setup({ ...idle, sorting });
    expect(header.sortIndex).to.equal('2');

    host.provider.sync({ ...idle, sorting, sortMode: 'single' });
    await element.updateComplete;

    expect(header.sortIndex).to.be.null;
  });

  it('reflects the sort in aria-sort', async () => {
    const { host, element } = await setup(idle);
    expect(ariaOf(element)?.ariaSort).to.equal('none');

    host.provider.sync({ ...idle, sorting: [{ key: 'name', direction: 'ascending' }] });
    await element.updateComplete;

    expect(ariaOf(element)?.ariaSort).to.equal('ascending');
  });

  it('reflects a resize in progress', async () => {
    const { host, element, header } = await setup(idle);
    expect(header.isResizing).to.be.false;

    host.provider.sync({ ...idle, resizing: true });
    await element.updateComplete;

    expect(header.isResizing).to.be.true;
  });

  it('sorts its column on click', async () => {
    const { host, header } = await setup(idle);

    header.sort();

    expect(host.actions.sort.calledOnceWith(NAME)).to.be.true;
  });

  it('starts and stops a resize through the actions', async () => {
    const { host, element, header } = await setup(idle);

    header.startResize();
    header.stopResize();

    expect(host.actions.resizeStart.calledOnceWith(element)).to.be.true;
    expect(host.actions.resizeStop.calledOnce).to.be.true;
  });
});
