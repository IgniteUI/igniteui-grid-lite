import { expect } from '@open-wc/testing';
import sinon from 'sinon';
import { GridModel } from '../src/controllers/model.js';
import type { ColumnConfiguration } from '../src/internal/types.js';
import { StringOperands } from '../src/operations/filter/operands/string.js';
import type { FilterExpression } from '../src/operations/filter/types.js';

type Item = { id: number; name: string };

// Reverse code point order.
const comparer = (a: string, b: string) => (a < b ? 1 : a > b ? -1 : 0);

const NAME: ColumnConfiguration<Item> = { field: 'name' };
const ID: ColumnConfiguration<Item> = { field: 'id', dataType: 'number' };

function setup() {
  const listener = sinon.spy();
  const model = new GridModel<Item>(listener);
  return { model, listener };
}

/** Casts a condition name the key's data type does not offer. */
function loose(expression: object) {
  return expression as FilterExpression<Item>;
}

describe('GridModel', () => {
  afterEach(() => sinon.restore());

  describe('Columns', () => {
    it('applies defaults', () => {
      const { model } = setup();
      model.setColumns([NAME]);

      expect(model.columns[0]).to.include({ field: 'name', dataType: 'string', sortable: false });
    });

    it('merges a patch by field and keeps the other options', () => {
      const { model } = setup();
      model.setColumns([{ field: 'name', sortable: true }]);
      model.patchColumns([{ field: 'name', width: '100px' }]);

      expect(model.columns[0]).to.include({ width: '100px', sortable: true });
    });

    it('ignores a patch for an unknown field', () => {
      const { model } = setup();
      model.setColumns([NAME]);
      model.patchColumns([{ field: 'id', width: '100px' }]);

      expect(model.columns).lengthOf(1);
    });

    it('returns a new array on every change', () => {
      const { model } = setup();
      model.setColumns([NAME]);
      const before = model.columns;
      model.patchColumns([{ field: 'name', width: '100px' }]);

      expect(model.columns).not.to.equal(before);
    });
  });

  describe('Sort resolution', () => {
    it('fills omitted options from the column', () => {
      const { model } = setup();
      model.setColumns([
        { field: 'name', sortingCaseSensitive: true, sortConfiguration: { comparer } },
      ]);
      model.sort([{ key: 'name', direction: 'ascending' }], 'merge');

      expect(model.query.sorting[0]).to.include({ caseSensitive: true, comparer });
    });

    it('keeps options set on the expression', () => {
      const { model } = setup();
      model.setColumns([{ field: 'name', sortingCaseSensitive: true }]);
      model.sort([{ key: 'name', direction: 'ascending', caseSensitive: false }], 'merge');

      expect(model.query.sorting[0].caseSensitive).to.be.false;
    });

    it('applies without a column, with default options', () => {
      const { model } = setup();
      model.sort([{ key: 'name', direction: 'descending' }], 'merge');

      expect(model.query.sorting[0]).to.include({ key: 'name', caseSensitive: false });
      expect(model.query.sorting[0].comparer).to.be.undefined;
    });

    for (const order of ['columns first', 'expressions first'] as const) {
      it(`resolves the same with ${order}`, () => {
        const { model } = setup();
        const columns = () =>
          model.setColumns([{ field: 'name', sortConfiguration: { comparer } }]);
        const sort = () => model.sort([{ key: 'name', direction: 'ascending' }], 'merge');

        const steps = order === 'columns first' ? [columns, sort] : [sort, columns];

        for (const step of steps) {
          step();
        }

        expect(model.query.sorting[0].comparer).to.equal(comparer);
      });
    }

    it('follows later column changes', () => {
      const { model } = setup();
      model.setColumns([NAME]);
      model.sort([{ key: 'name', direction: 'ascending' }], 'merge');
      model.patchColumns([{ field: 'name', sortingCaseSensitive: true }]);

      expect(model.query.sorting[0].caseSensitive).to.be.true;
    });
  });

  describe('Filter resolution', () => {
    it('resolves a condition name against the column data type', () => {
      const { model } = setup();
      model.setColumns([NAME]);
      model.filter([{ key: 'name', condition: 'contains', searchTerm: 'a' }], 'append');

      expect(model.query.filtering[0].ands[0].condition).to.equal(StringOperands.contains);
    });

    it('keeps a condition name without a column unresolved', () => {
      const { model } = setup();
      model.filter([{ key: 'name', condition: 'contains', searchTerm: 'a' }], 'append');

      expect(model.query.filtering).to.be.empty;
      expect(model.filtering).lengthOf(1);
    });

    it('resolves once the column arrives', () => {
      const { model } = setup();
      model.filter([{ key: 'name', condition: 'contains', searchTerm: 'a' }], 'append');
      model.setColumns([NAME]);

      expect(model.query.filtering[0].ands).lengthOf(1);
    });

    it('applies a condition operation without a column', () => {
      const { model } = setup();
      model.filter(
        [{ key: 'name', condition: StringOperands.contains, searchTerm: 'a' }],
        'append'
      );

      expect(model.query.filtering[0].ands[0].condition).to.equal(StringOperands.contains);
    });

    it('keeps a name the data type lacks unresolved and warns once', () => {
      const warn = sinon.stub(console, 'warn');
      const { model } = setup();
      model.setColumns([ID]);
      model.filter([loose({ key: 'id', condition: 'contains', searchTerm: 1 })], 'append');
      model.patchColumns([{ field: 'id', width: '100px' }]);

      expect(model.query.filtering).to.be.empty;
      expect(model.filtering).lengthOf(1);
      expect(warn.callCount).to.equal(1);
    });

    it('does not take inherited object members for conditions', () => {
      sinon.stub(console, 'warn');
      const { model } = setup();
      model.setColumns([NAME]);
      model.filter([loose({ key: 'name', condition: 'toString', searchTerm: 'a' })], 'append');

      expect(model.query.filtering).to.be.empty;
    });

    it('resolves again when the data type changes back', () => {
      sinon.stub(console, 'warn');
      const { model } = setup();
      model.setColumns([NAME]);
      model.filter([{ key: 'name', condition: 'contains', searchTerm: 'a' }], 'append');
      model.patchColumns([{ field: 'name', dataType: 'number' }]);

      expect(model.query.filtering).to.be.empty;

      model.patchColumns([{ field: 'name', dataType: 'string' }]);

      expect(model.query.filtering[0].ands).lengthOf(1);
    });

    it('fills omitted case sensitivity from the column, live', () => {
      const { model } = setup();
      model.setColumns([NAME]);
      model.filter([{ key: 'name', condition: 'contains', searchTerm: 'a' }], 'append');
      model.patchColumns([{ field: 'name', filteringCaseSensitive: true }]);

      expect(model.query.filtering[0].ands[0].caseSensitive).to.be.true;
    });

    it('keeps case sensitivity set on the expression', () => {
      const { model } = setup();
      model.setColumns([{ field: 'name', filteringCaseSensitive: true }]);
      model.filter(
        [{ key: 'name', condition: 'contains', searchTerm: 'a', caseSensitive: false }],
        'append'
      );

      expect(model.query.filtering[0].ands[0].caseSensitive).to.be.false;
    });

    it('leaves unresolved expressions out of the query', () => {
      sinon.stub(console, 'warn');
      const { model } = setup();
      model.setColumns([NAME]);
      model.filter(
        [
          { key: 'name', condition: 'contains', searchTerm: 'd', criteria: 'or' },
          loose({ key: 'name', condition: 'greaterThan', searchTerm: 1, criteria: 'or' }),
          { key: 'id', condition: 'equals', searchTerm: 1 },
        ],
        'append'
      );

      // `id` has no column: no group. The unresolved `or` does not widen `name`.
      expect(model.query.filtering.map((group) => group.key)).to.eql(['name']);
      expect(model.query.filtering[0].ors).lengthOf(1);
    });

    it('groups by column and criteria, `and` by default', () => {
      const { model } = setup();
      model.setColumns([NAME]);
      model.filter(
        [
          { key: 'name', condition: 'contains', searchTerm: 'a' },
          { key: 'name', condition: 'contains', searchTerm: 'b', criteria: 'or' },
        ],
        'append'
      );

      const [group] = model.query.filtering;
      expect(group.ands).lengthOf(1);
      expect(group.ors).lengthOf(1);
    });
  });

  describe('Writes', () => {
    it('replaces or merges sorting', () => {
      const { model } = setup();
      model.sort([{ key: 'id', direction: 'ascending' }], 'merge');
      model.sort([{ key: 'name', direction: 'ascending', caseSensitive: true }], 'merge');
      model.sort([{ key: 'name', direction: 'descending' }], 'merge');

      expect(model.sorting).to.eql([
        { key: 'id', direction: 'ascending' },
        { key: 'name', direction: 'descending', caseSensitive: true },
      ]);

      model.sort([{ key: 'name', direction: 'ascending' }], 'replace');

      expect(model.sorting).to.eql([{ key: 'name', direction: 'ascending' }]);
    });

    it("removes a sort with direction 'none'", () => {
      const { model } = setup();
      model.sort([{ key: 'name', direction: 'ascending' }], 'merge');
      model.sort([{ key: 'name', direction: 'none' }], 'merge');
      model.sort([{ key: 'id', direction: 'none' }], 'replace');

      expect(model.sorting).to.be.empty;
    });

    it('replaces or appends filters', () => {
      const { model } = setup();
      model.filter([{ key: 'name', condition: 'contains', searchTerm: 'a' }], 'append');
      model.filter([{ key: 'name', condition: 'contains', searchTerm: 'b' }], 'append');

      expect(model.filtering).lengthOf(2);

      model.filter([{ key: 'id', condition: 'equals', searchTerm: 1 }], 'replace');

      expect(model.filtering).to.eql([{ key: 'id', condition: 'equals', searchTerm: 1 }]);
    });

    it('clears one column or all', () => {
      const { model } = setup();
      model.sort(
        [
          { key: 'id', direction: 'ascending' },
          { key: 'name', direction: 'ascending' },
        ],
        'merge'
      );
      model.filter([{ key: 'name', condition: 'contains', searchTerm: 'a' }], 'append');

      model.clear('sort', 'id');
      expect(model.sorting.map((e) => e.key)).to.eql(['name']);

      model.clear('filter');
      expect(model.filtering).to.be.empty;
    });

    it('returns expressions as given', () => {
      const { model } = setup();
      model.setColumns([NAME]);
      model.filter([{ key: 'name', condition: 'contains', searchTerm: 'a' }], 'append');

      expect(model.filtering).to.eql([{ key: 'name', condition: 'contains', searchTerm: 'a' }]);
    });

    it('neither mutates the caller objects nor exposes its own', () => {
      const { model } = setup();
      const given: FilterExpression<Item> = { key: 'name', condition: 'contains', searchTerm: 'a' };
      model.setColumns([NAME]);
      model.filter([given], 'append');

      model.filtering[0].searchTerm = 'b';

      expect(given).to.eql({ key: 'name', condition: 'contains', searchTerm: 'a' });
      expect(model.filtering[0].searchTerm).to.equal('a');
    });
  });

  describe('Filter entries', () => {
    it('lists every expression of the column, unresolved without `resolved`', () => {
      sinon.stub(console, 'warn');
      const { model } = setup();
      model.setColumns([NAME]);
      model.filter(
        [
          { key: 'name', condition: 'contains', searchTerm: 'a' },
          loose({ key: 'name', condition: 'greaterThan', searchTerm: 1 }),
        ],
        'append'
      );

      const [resolved, unresolved] = model.entries('name');
      expect(resolved.resolved).to.exist;
      expect(unresolved.resolved).to.be.undefined;
    });

    it('returns the entries a write adds', () => {
      const { model } = setup();
      const added = model.filter(
        [
          { key: 'name', condition: 'contains', searchTerm: 'a' },
          { key: 'name', condition: 'contains', searchTerm: 'b' },
        ],
        'append'
      );

      expect(added).to.eql(model.entries('name'));
      expect(added[0]).to.equal(model.entries('name')[0]);
    });

    it('tells whether an entry is still stored', () => {
      const { model } = setup();
      const [entry] = model.filter(
        [{ key: 'name', condition: 'contains', searchTerm: 'a' }],
        'append'
      );

      expect(model.has(entry)).to.be.true;

      model.clear('filter');

      expect(model.has(entry)).to.be.false;
    });

    it('keeps entry identity across changes', () => {
      const { model } = setup();
      model.setColumns([NAME]);
      model.filter([{ key: 'name', condition: 'contains', searchTerm: 'a' }], 'append');
      const [entry] = model.entries('name');

      model.patchColumns([{ field: 'name', filteringCaseSensitive: true }]);

      expect(model.entries('name')[0]).to.equal(entry);
      expect(entry.resolved?.caseSensitive).to.be.true;
    });

    it('modifies an entry in place, keeping its column', () => {
      const { model } = setup();
      model.setColumns([NAME, ID]);
      model.filter([{ key: 'name', condition: 'contains', searchTerm: 'a' }], 'append');
      const [entry] = model.entries('name');

      model.modify(entry, loose({ key: 'id', condition: 'startsWith', searchTerm: 'b' }));

      expect(model.entries('name')[0]).to.equal(entry);
      expect(model.filtering).to.eql([{ key: 'name', condition: 'startsWith', searchTerm: 'b' }]);
    });

    it('saves into a stored entry, else adds', () => {
      const { model } = setup();
      model.setColumns([NAME]);
      const added = model.save({ key: 'name', condition: 'contains', searchTerm: 'a' });

      const saved = model.save({ key: 'name', condition: 'contains', searchTerm: 'b' }, added);
      model.remove(added);
      const readded = model.save({ key: 'name', condition: 'contains', searchTerm: 'c' }, added);

      expect(saved === added, 'modifies the stored entry').to.be.true;
      expect(readded === added, 'adds once the entry is gone').to.be.false;
      expect(model.filtering).to.eql([{ key: 'name', condition: 'contains', searchTerm: 'c' }]);
    });

    it('removes an entry', () => {
      const { model } = setup();
      model.setColumns([NAME]);
      model.filter([{ key: 'name', condition: 'contains', searchTerm: 'a' }], 'append');

      model.remove(model.entries('name')[0]);

      expect(model.filtering).to.be.empty;
    });

    it('ignores an entry that is no longer stored', () => {
      const { model } = setup();
      model.setColumns([NAME]);
      model.filter([{ key: 'name', condition: 'contains', searchTerm: 'a' }], 'append');
      const [entry] = model.entries('name');
      model.clear('filter');

      model.modify(entry, { key: 'name', condition: 'contains', searchTerm: 'b' });

      expect(model.filtering).to.be.empty;
    });

    it('keeps stored expressions frozen', () => {
      const { model } = setup();
      model.setColumns([NAME]);
      model.filter([{ key: 'name', condition: 'contains', searchTerm: 'a' }], 'append');
      const [entry] = model.entries('name');

      expect(() => {
        (entry.expression as FilterExpression<Item>).searchTerm = 'b';
      }).to.throw();
    });
  });

  describe('Change notification', () => {
    it('keeps the identity of the query part that did not change', () => {
      const { model } = setup();
      model.filter(
        [{ key: 'name', condition: StringOperands.contains, searchTerm: 'a' }],
        'append'
      );
      const { filtering } = model.query;

      model.sort([{ key: 'name', direction: 'ascending' }], 'merge');

      expect(model.query.filtering).to.equal(filtering);
    });

    it('replaces the query object when the resolved query changes', () => {
      const { model } = setup();
      const query = model.query;

      model.sort([{ key: 'name', direction: 'ascending' }], 'merge');

      expect(model.query).not.to.equal(query);
    });

    it('keeps the query object for column changes the query ignores', () => {
      const { model } = setup();
      model.setColumns([NAME]);
      const query = model.query;

      model.patchColumns([{ field: 'name', width: '100px', header: 'Name' }]);
      model.patchColumns([{ field: 'name', sortingCaseSensitive: true }]);

      expect(model.query).to.equal(query);
    });

    it('replaces the query object when a column change re-resolves an expression', () => {
      const { model } = setup();
      model.setColumns([NAME]);
      model.sort([{ key: 'name', direction: 'ascending' }], 'merge');
      const query = model.query;

      model.patchColumns([{ field: 'name', sortingCaseSensitive: true }]);

      expect(model.query).not.to.equal(query);
    });

    it('replaces the query object when an unresolved filter resolves', () => {
      const { model } = setup();
      const query = model.query;
      model.filter([{ key: 'name', condition: 'contains', searchTerm: 'a' }], 'append');

      expect(model.query).to.equal(query);

      model.setColumns([NAME]);

      expect(model.query).not.to.equal(query);
    });

    it('keeps the query object for an identical rewrite', () => {
      const { model } = setup();
      model.sort([{ key: 'name', direction: 'ascending' }], 'merge');
      const query = model.query;

      model.sort([{ key: 'name', direction: 'ascending' }], 'replace');

      expect(model.query).to.equal(query);
    });

    it('calls the listener once per write, whether the query changed or not', () => {
      const { model, listener } = setup();

      model.sort([{ key: 'name', direction: 'ascending' }], 'merge');
      model.sort([{ key: 'name', direction: 'ascending' }], 'replace');

      expect(listener.callCount).to.equal(2);
    });
  });
});
