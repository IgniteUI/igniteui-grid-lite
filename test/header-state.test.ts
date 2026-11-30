import { consume } from '@lit/context';
import { expect } from '@open-wc/testing';
import { LitElement } from 'lit';
import type { HeaderState, HeaderValues } from '../src/controllers/header-state.js';
import { HEADER_STATE_CONTEXT } from '../src/internal/context.js';
import { mountUnderHost } from './utils/header-state-host.js';

type Item = { id: number; name: string };

const values: HeaderValues<Item> = {
  sorting: [{ key: 'name', direction: 'ascending' }],
  sortMode: 'multiple',
  resizing: false,
  filterEditor: undefined,
};

/** Counts its updates: each one is a re-render. */
class StateConsumer extends LitElement {
  @consume({ context: HEADER_STATE_CONTEXT, subscribe: true })
  public state?: HeaderState<Item>;

  public updates = 0;

  protected override updated() {
    this.updates++;
  }
}

customElements.define('test-header-state-consumer', StateConsumer);

async function setup() {
  const consumer = new StateConsumer();
  const host = await mountUnderHost(consumer, values);

  return { host, consumer };
}

describe('HeaderStateProvider', () => {
  it('provides the synced values', async () => {
    const { consumer } = await setup();

    expect(consumer.state).to.include(values);
  });

  it('keeps the state, and the consumer idle, when nothing changed', async () => {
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
    ['filterEditor', { filterEditor: 'name' }],
  ];

  for (const [field, change] of changes) {
    it(`provides new state, with the same actions, when ${field} changes`, async () => {
      const { host, consumer } = await setup();
      const view = consumer.state;

      host.provider.sync({ ...values, ...change });
      await consumer.updateComplete;

      expect(consumer.state).not.to.equal(view);
      expect(consumer.state).to.include(change);
      expect(consumer.state?.actions).to.equal(host.actions);
    });
  }
});
