import { expect, html } from '@open-wc/testing';
import { getCurrentI18n, setCurrentI18n } from 'igniteui-i18n-core';
import sinon from 'sinon';
import { createCellText } from '../src/internal/format.js';
import type { ColumnConfiguration, IgcCellContext, Keys } from '../src/internal/types.js';
import { NumberOperands } from '../src/operations/filter/operands/number.js';
import GridTestFixture from './utils/grid-fixture.js';
import data, { type TestData } from './utils/test-data.js';

type Item = { price: number | null | undefined; name: string };

const USD: Intl.NumberFormatOptions = { style: 'currency', currency: 'USD' };

/** The expected text, built the way users would: avoids hard-coding Intl's spaces. */
const intl = (locale: string, options: Intl.NumberFormatOptions, value: number) =>
  new Intl.NumberFormat(locale, options).format(value);

describe('Formatting', () => {
  afterEach(() => sinon.restore());

  describe('createCellText', () => {
    const record: Item = { price: 1200, name: 'Lamp' };
    const price = (config: Partial<ColumnConfiguration<Item>>) =>
      ({ field: 'price', dataType: 'number', ...config }) as ColumnConfiguration<Item>;

    /** The cell text of `column` for `record` with `value` in its field. */
    const formatCell = (column: ColumnConfiguration<Item>, value: unknown, locale = 'en-US') =>
      createCellText([column], locale)(column.field, { ...record, [column.field]: value });

    it('shows the raw value as text without formatting', () => {
      expect(formatCell(price({}), 1200)).to.equal('1200');
      expect(formatCell(price({}), null)).to.equal('');
      expect(formatCell(price({}), undefined)).to.equal('');
    });

    it('applies formatOptions in the locale', () => {
      const column = price({ formatOptions: USD });

      expect(formatCell(column, 1200)).to.equal('$1,200.00');
      expect(formatCell(column, 1200, 'de-DE')).to.equal(intl('de-DE', USD, 1200));
    });

    it('shows nothing for null and undefined with formatOptions', () => {
      const column = price({ formatOptions: USD });

      expect(formatCell(column, null)).to.equal('');
      expect(formatCell(column, undefined)).to.equal('');
    });

    it('passes the value and the record to formatter, null included', () => {
      const formatter = sinon.spy((value: unknown, _record: Item) =>
        value == null ? '—' : `#${value}`
      );
      const column = price({ formatter, formatOptions: USD });

      expect(formatCell(column, 1200)).to.equal('#1200');
      expect(formatCell(column, null)).to.equal('—');
      expect(formatter.firstCall.args[1].name).to.equal(record.name);
    });

    it('shows the raw value for a field it has no column for', () => {
      expect(createCellText<Item>([])('name', record)).to.equal('Lamp');
    });

    it('lets a throwing formatter throw', () => {
      const column = price({
        formatter: () => {
          throw new Error('user bug');
        },
      });

      expect(() => formatCell(column, 1)).to.throw('user bug');
    });

    it('warns once and shows the raw value on invalid formatOptions', () => {
      const warn = sinon.stub(console, 'warn');
      const formatOptions: Intl.NumberFormatOptions = { style: 'currency' };

      // Two column objects: a patched column keeps its options object.
      expect(formatCell(price({ formatOptions }), 1200)).to.equal('1200');
      expect(formatCell(price({ formatOptions }), 1200)).to.equal('1200');
      expect(warn.callCount).to.equal(1);
    });

    it('warns once and ignores formatOptions on other data types', () => {
      const warn = sinon.stub(console, 'warn');
      const formatOptions: Intl.NumberFormatOptions = { style: 'percent' };
      const name = (): ColumnConfiguration<Item> => ({ field: 'name', formatOptions });

      expect(formatCell(name(), 'Lamp')).to.equal('Lamp');
      expect(formatCell(name(), 'Lamp')).to.equal('Lamp');
      expect(warn.callCount).to.equal(1);
    });
  });

  describe('Grid', () => {
    class FormatFixture extends GridTestFixture<TestData> {
      public column(key: Keys<TestData>) {
        return this.columnElement(key)!;
      }

      /** Runs `change`, then waits for the grid to render it. */
      public async updateWith(change: () => void) {
        change();
        await this.waitForUpdate();
      }
    }

    const TDD = new FormatFixture(data);

    beforeEach(async () => await TDD.setUp());
    afterEach(() => TDD.tearDown());

    /** Text of a cell in the first rendered row. */
    const text = (key: Keys<TestData>) =>
      TDD.rows.first.cells.get(key).element.renderRoot.textContent?.trim();

    it('formats a number column through formatOptions', async () => {
      await TDD.updateColumns({ field: 'id', dataType: 'number', formatOptions: USD });

      expect(text('id')).to.equal('$1.00');
    });

    it('reads formatOptions from the format-options attribute', async () => {
      await TDD.updateColumns({ field: 'id', dataType: 'number' });
      await TDD.updateWith(() =>
        TDD.column('id').setAttribute('format-options', '{"style":"percent"}')
      );

      expect(text('id')).to.equal('100%');

      await TDD.updateWith(() => TDD.column('id').removeAttribute('format-options'));

      expect(text('id')).to.equal('1');
    });

    it('warns on invalid format-options JSON and shows the raw value', async () => {
      const warn = sinon.stub(console, 'warn');
      await TDD.updateColumns({ field: 'id', dataType: 'number' });
      await TDD.updateWith(() =>
        TDD.column('id').setAttribute('format-options', '{style: percent}')
      );

      expect(text('id')).to.equal('1');
      expect(warn.callCount).to.equal(1);
    });

    it('warns on format-options JSON that is not an object and shows the raw value', async () => {
      const warn = sinon.stub(console, 'warn');
      await TDD.updateColumns({ field: 'id', dataType: 'number' });
      await TDD.updateWith(() => TDD.column('id').setAttribute('format-options', '"percent"'));
      await TDD.updateWith(() => TDD.column('name').setAttribute('format-options', '"percent"'));

      expect(text('id')).to.equal('1');
      expect(text('name')).to.equal('A');
      expect(warn.callCount).to.equal(2);
    });

    it('prefers formatter over formatOptions', async () => {
      await TDD.updateColumns({
        field: 'id',
        dataType: 'number',
        formatOptions: USD,
        formatter: (value, record) => `${value}-${record.name}`,
      });

      expect(text('id')).to.equal('1-A');
    });

    it('formats in the grid locale', async () => {
      await TDD.updateColumns({ field: 'id', dataType: 'number', formatOptions: USD });
      await TDD.updateWith(() => TDD.grid.setAttribute('locale', 'de-DE'));

      expect(text('id')).to.equal(intl('de-DE', USD, 1));
    });

    it('follows the global locale without its own', async () => {
      const initial = getCurrentI18n();
      await TDD.updateColumns({ field: 'id', dataType: 'number', formatOptions: USD });

      try {
        await TDD.updateWith(() => setCurrentI18n('de-DE'));
        expect(text('id')).to.equal(intl('de-DE', USD, 1));

        // Its own locale wins.
        await TDD.updateProperty('locale', 'en-US');
        expect(text('id')).to.equal('$1.00');

        await TDD.updateProperty('locale', undefined);
        expect(text('id')).to.equal(intl('de-DE', USD, 1));
      } finally {
        setCurrentI18n(initial);
      }
    });

    it('applies a global locale change made while detached', async () => {
      const initial = getCurrentI18n();
      const parent = TDD.grid.parentElement!;
      await TDD.updateColumns({ field: 'id', dataType: 'number', formatOptions: USD });

      try {
        TDD.grid.remove();
        setCurrentI18n('de-DE');
        await TDD.updateWith(() => parent.append(TDD.grid));

        expect(text('id')).to.equal(intl('de-DE', USD, 1));
      } finally {
        setCurrentI18n(initial);
      }
    });

    it('warns once on an invalid locale and uses the global one', async () => {
      const warn = sinon.stub(console, 'warn');
      await TDD.updateColumns({ field: 'id', dataType: 'number', formatOptions: USD });
      await TDD.updateProperty('locale', 'not_a_locale');

      // Validated on assignment, not per update.
      await TDD.updateWith(() => TDD.grid.requestUpdate());

      expect(text('id')).to.equal(intl(getCurrentI18n(), USD, 1));
      expect(warn.callCount).to.equal(1);
    });

    it('passes the formatted and the raw value to a cell template', async () => {
      await TDD.updateColumns({
        field: 'id',
        dataType: 'number',
        formatOptions: USD,
        cellTemplate: ({ value, formattedValue }: IgcCellContext<TestData, 'id'>) =>
          html`<b>${formattedValue}</b><i>${value}</i>`,
      });

      expect(TDD.rows.first.cells.get('id').element).shadowDom.equal('<b>$1.00</b><i>1</i>');
    });

    it('sorts and filters by the raw value', async () => {
      // Text order is the reverse of the value order.
      await TDD.updateColumns({
        field: 'id',
        dataType: 'number',
        formatter: (value) => String(100 - value),
      });
      await TDD.sort({ key: 'id', direction: 'ascending' });
      await TDD.filter({ key: 'id', condition: NumberOperands.greaterThan, searchTerm: 6 });

      expect(text('id')).to.equal('93');
    });

    it('formats a recycled row from its new record', async () => {
      await TDD.updateColumns({
        field: 'importance',
        formatter: (value, record) => `${value} #${record.id}`,
      });
      expect(text('importance')).to.equal('medium #1');

      // The first row now shows id 3: same importance, other record.
      await TDD.filter({ key: 'id', condition: NumberOperands.greaterThan, searchTerm: 2 });

      expect(text('importance')).to.equal('medium #3');
    });
  });
});
