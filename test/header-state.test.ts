import { consume } from '@lit/context';
import { expect, fixture, html } from '@open-wc/testing';
import { LitElement } from 'lit';
import {
  type HeaderActions,
  type HeaderState,
  HeaderStateProvider,
  type HeaderValues,
} from '../src/controllers/header-state.js';
import { HEADER_STATE_CONTEXT } from '../src/internal/context.js';

type Item = { id: number; name: string };

const HOST_TAG = 'test-header-state-host';
const CONSUMER_TAG = 'test-header-state-consumer';

const actions = {} as HeaderActions<Item>;

const values: HeaderValues<Item> = {
  sorting: [{ key: 'name', direction: 'ascending' }],
  sortMode: 'multiple',
  resizing: false,
  filtering: undefined,
};

class StateHost extends LitElement {
  public readonly provider = new HeaderStateProvider<Item>(this, actions);

  protected override render() {
    return html`<slot></slot>`;
  }
}

/** Counts its updates: each one is a re-render. */
class StateConsumer extends LitElement {
  @consume({ context: HEADER_STATE_CONTEXT, subscribe: true })
  public state?: HeaderState<Item>;

  public updates = 0;

  protected override updated() {
    this.updates++;
  }
}

if (!customElements.get(HOST_TAG)) {
  customElements.define(HOST_TAG, StateHost);
  customElements.define(CONSUMER_TAG, StateConsumer);
}

async function setup() {
  const host = await fixture<StateHost>(
    html`<test-header-state-host><test-header-state-consumer></test-header-state-consumer></test-header-state-host>`
  );
  const consumer = host.querySelector<StateConsumer>(CONSUMER_TAG)!;

  host.provider.sync(values);
  await consumer.updateComplete;

  return { host, consumer };
}

describe('HeaderStateProvider', () => {
  it('provides the synced values', async () => {
    const { consumer } = await setup();

    expect(consumer.state).to.include(values);
  });

  it('keeps the view, and the consumer idle, when nothing changed', async () => {
    const { host, consumer } = await setup();
    const view = consumer.state;
    const updates = consumer.updates;

    host.provider.sync({ ...values });
    await consumer.updateComplete;

    expect(consumer.state).to.equal(view);
    expect(consumer.updates).to.equal(updates);
  });

  const changes: [string, Partial<HeaderValues<Item>>][] = [
    ['sorting', { sorting: [] }],
    ['sortMode', { sortMode: 'single' }],
    ['resizing', { resizing: true }],
    ['filtering', { filtering: 'name' }],
  ];

  for (const [field, change] of changes) {
    it(`provides a new view when ${field} changes`, async () => {
      const { host, consumer } = await setup();
      const view = consumer.state;

      host.provider.sync({ ...values, ...change });
      await consumer.updateComplete;

      expect(consumer.state).not.to.equal(view);
      expect(consumer.state).to.include(change);
    });
  }

  it('keeps the actions across views', async () => {
    const { host, consumer } = await setup();

    host.provider.sync({ ...values, resizing: true });
    await consumer.updateComplete;

    expect(consumer.state?.actions).to.equal(actions);
  });
});
