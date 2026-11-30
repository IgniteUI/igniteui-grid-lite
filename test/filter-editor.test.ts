import { expect } from '@open-wc/testing';
import sinon from 'sinon';
import type { FilterEventType } from '../src/controllers/filter.js';
import {
  FilterEditor,
  type FilterWriter,
  type ShownEntry,
} from '../src/controllers/filter-editor.js';
import { type FilterEntry, GridModel } from '../src/controllers/model.js';
import type { Keys } from '../src/internal/types.js';
import type { FilterExpression } from '../src/operations/filter/types.js';

type Item = { id: number; name: string; active: boolean };

/** Writes straight to the model, like `FilterController` without events. */
class StandInWriter implements FilterWriter<Item> {
  public readonly types: FilterEventType[] = [];
  #cancelNext = false;

  constructor(private readonly model: GridModel<Item>) {}

  /** Cancels the next write. */
  public cancel(): void {
    this.#cancelNext = true;
  }

  public filterWithEvent(
    expression: FilterExpression<Item>,
    type: FilterEventType,
    entry?: FilterEntry<Item>
  ): FilterEntry<Item> | undefined {
    return this.#proceed(type) ? this.model.save(expression, entry) : undefined;
  }

  public removeExpression(entry: FilterEntry<Item>): void {
    if (this.#proceed('remove')) {
      this.model.remove(entry);
    }
  }

  public removeAllExpressions(key: Keys<Item>): void {
    if (this.#proceed('remove')) {
      this.model.clear('filter', key);
    }
  }

  #proceed(type: FilterEventType): boolean {
    this.types.push(type);

    const canceled = this.#cancelNext;
    this.#cancelNext = false;

    return !canceled;
  }
}

function setup() {
  const model = new GridModel<Item>(() => {});
  model.setColumns([
    { field: 'id', dataType: 'number', filterable: true },
    { field: 'name', filterable: true },
    { field: 'active', dataType: 'boolean' },
  ]);

  const writer = new StandInWriter(model);
  const onChange = sinon.spy();
  const editor = new FilterEditor(model, writer, onChange);

  return { model, writer, editor, onChange };
}

type Context = ReturnType<typeof setup>;

// Plain values only: failing asserts on operations stall the runner.

function openColumn(editor: FilterEditor<Item>): Keys<Item> | undefined {
  return editor.state.open?.column.field;
}

function conditionOf(editor: FilterEditor<Item>): string | undefined {
  return editor.state.open?.draft.condition.name;
}

function edits(editor: FilterEditor<Item>, entry?: FilterEntry<Item>): boolean {
  return editor.state.open?.entry === entry;
}

function shown(editor: FilterEditor<Item>, key: Keys<Item>): readonly ShownEntry<Item>[] {
  return editor.state.entries.get(key) ?? [];
}

describe('FilterEditor', () => {
  describe('session', () => {
    it('starts closed', () => {
      const { editor } = setup();

      expect(openColumn(editor)).to.be.undefined;
    });

    it('opens with a new draft on the first condition', () => {
      const { editor, onChange } = setup();

      editor.open('name');

      expect(openColumn(editor)).to.equal('name');
      expect(edits(editor, undefined)).to.be.true;
      expect(editor.state.open?.text).to.equal('');
      expect(conditionOf(editor)).to.equal('contains');
      expect(onChange.calledOnce).to.be.true;
    });

    it('opens on an entry, with its values', () => {
      const { model, editor } = setup();
      model.filter([{ key: 'name', condition: 'startsWith', searchTerm: 'a' }], 'append');
      const [entry] = shown(editor, 'name');

      editor.open('name', entry);

      expect(edits(editor, entry)).to.be.true;
      expect(editor.state.open?.text).to.equal('a');
      expect(conditionOf(editor)).to.equal('startsWith');
    });

    it('does not open on a column it cannot filter', () => {
      const { editor } = setup();

      editor.open('active');

      expect(openColumn(editor)).to.be.undefined;
    });

    it('moves only while open, and only to a filterable column', () => {
      const { editor } = setup();

      editor.move('id');
      expect(openColumn(editor)).to.be.undefined;

      editor.open('name');
      editor.move('active');
      expect(openColumn(editor)).to.equal('name');

      editor.move('id');
      expect(openColumn(editor)).to.equal('id');
      expect(conditionOf(editor)).to.equal('equals');
    });

    it('closes', () => {
      const { editor } = setup();
      editor.open('name');

      editor.close();

      expect(openColumn(editor)).to.be.undefined;
    });
  });

  describe('input', () => {
    it('adds, then modifies the same entry', () => {
      const { model, writer, editor } = setup();
      editor.open('name');

      editor.input('a');
      editor.input('ab');

      expect(writer.types).to.eql(['add', 'modify']);
      expect(model.filtering).to.eql([{ key: 'name', condition: 'contains', searchTerm: 'ab' }]);
    });

    it('parses numbers. An invalid term removes the edited entry', () => {
      const { model, writer, editor } = setup();
      editor.open('id');

      editor.input('3');
      expect(model.filtering[0].searchTerm).to.equal(3);

      editor.input('x');
      expect(writer.types).to.eql(['add', 'remove']);
      expect(model.filtering).to.be.empty;
    });

    it('an empty term removes the edited entry', () => {
      const { model, writer, editor } = setup();
      editor.open('name');

      editor.input('a');
      editor.input('');

      expect(writer.types).to.eql(['add', 'remove']);
      expect(model.filtering).to.be.empty;
      expect(editor.state.open?.text).to.equal('');
    });

    it('keeps the text as typed after a commit', () => {
      const { model, editor } = setup();
      editor.open('id');

      editor.input('5.');

      expect(model.filtering[0].searchTerm).to.equal(5);
      expect(editor.state.open?.text).to.equal('5.');
    });

    it('keeps the text while it is no term', () => {
      const { model, editor } = setup();
      editor.open('id');

      editor.input('5');
      editor.input('-');

      expect(editor.state.open?.text).to.equal('-');
      expect(model.filtering).to.be.empty;
    });

    it('next starts a new draft: the next term adds', () => {
      const { model, writer, editor } = setup();
      editor.open('name');
      editor.input('a');

      editor.next();
      expect(editor.state.open?.text).to.equal('');

      editor.input('b');
      expect(writer.types).to.eql(['add', 'add']);
      expect(model.filtering).lengthOf(2);
    });
  });

  describe('condition', () => {
    it('without a term, only changes the draft', () => {
      const { writer, editor } = setup();
      editor.open('name');

      editor.condition('startsWith');

      expect(writer.types).to.be.empty;
      expect(conditionOf(editor)).to.equal('startsWith');
    });

    it('with a term, modifies the edited entry', () => {
      const { model, writer, editor } = setup();
      editor.open('name');
      editor.input('a');

      editor.condition('startsWith');

      expect(writer.types).to.eql(['add', 'modify']);
      expect(model.filtering).to.eql([{ key: 'name', condition: 'startsWith', searchTerm: 'a' }]);
    });

    it('a unary condition on a new draft adds, then modifies', () => {
      const { model, writer, editor } = setup();
      editor.open('name');

      editor.condition('empty');
      editor.condition('notEmpty');

      expect(writer.types).to.eql(['add', 'modify']);
      expect(model.filtering).lengthOf(1);
    });

    it('a unary condition after a cleared input stores no term', () => {
      const { model, editor } = setup();
      editor.open('name');
      editor.input('a');
      editor.input('');

      editor.condition('empty');

      expect(model.filtering).to.eql([{ key: 'name', condition: 'empty' }]);
    });

    it('ignores a condition the column does not offer', () => {
      const { writer, editor } = setup();
      editor.open('name');

      editor.condition('greaterThan');

      expect(writer.types).to.be.empty;
      expect(conditionOf(editor)).to.equal('contains');
    });
  });

  describe('canceled filtering', () => {
    it('keeps the typed term: a condition change commits it', () => {
      const { model, writer, editor } = setup();
      editor.open('name');

      writer.cancel();
      editor.input('m');
      expect(model.filtering).to.be.empty;
      expect(editor.state.open?.text).to.equal('m');

      editor.condition('startsWith');
      expect(model.filtering).to.eql([{ key: 'name', condition: 'startsWith', searchTerm: 'm' }]);
    });

    it('keeps editing the same entry', () => {
      const { model, writer, editor } = setup();
      editor.open('name');
      editor.input('a');

      writer.cancel();
      editor.input('b');
      editor.input('c');

      expect(writer.types).to.eql(['add', 'modify', 'modify']);
      expect(model.filtering).to.eql([{ key: 'name', condition: 'contains', searchTerm: 'c' }]);
    });
  });

  describe('chips', () => {
    it('edit: the draft takes the entry values', () => {
      const { model, editor } = setup();
      model.filter(
        [
          { key: 'name', condition: 'contains', searchTerm: 'a' },
          { key: 'name', condition: 'endsWith', searchTerm: 'b' },
        ],
        'append'
      );
      const [, second] = shown(editor, 'name');
      editor.open('name');

      editor.edit(second);

      expect(edits(editor, second)).to.be.true;
      expect(editor.state.open?.text).to.equal('b');
      expect(conditionOf(editor)).to.equal('endsWith');
    });

    it('toggleCriteria: the edited entry keeps the toggle on its next commit', () => {
      const { model, editor } = setup();
      editor.open('name');
      editor.input('a');
      editor.next();
      editor.input('b');
      const [, second] = shown(editor, 'name');

      editor.toggleCriteria(second);
      editor.input('bc');

      expect(model.filtering[1]).to.include({ searchTerm: 'bc', criteria: 'or' });
    });

    it('remove: removing the edited entry starts a new draft', () => {
      const { model, editor } = setup();
      editor.open('name');
      editor.input('a');

      editor.remove(editor.state.open!.entry!);

      expect(model.filtering).to.be.empty;
      expect(edits(editor, undefined)).to.be.true;
      expect(editor.state.open?.text).to.equal('');
    });

    it('removeAll clears the open column only', () => {
      const { model, editor } = setup();
      model.filter(
        [
          { key: 'name', condition: 'contains', searchTerm: 'a' },
          { key: 'id', condition: 'equals', searchTerm: 1 },
        ],
        'append'
      );
      editor.open('name');

      editor.removeAll();

      expect(model.filtering.map((expression) => expression.key)).to.eql(['id']);
    });
  });

  describe('column changes', () => {
    const changes: [string, (model: GridModel<Item>) => void, (model: GridModel<Item>) => void][] =
      [
        [
          'hidden',
          (model) => model.patchColumns([{ field: 'name', hidden: true }]),
          (model) => model.patchColumns([{ field: 'name', hidden: false }]),
        ],
        [
          'made non-filterable',
          (model) => model.patchColumns([{ field: 'name', filterable: false }]),
          (model) => model.patchColumns([{ field: 'name', filterable: true }]),
        ],
        [
          'removed',
          (model) => model.setColumns([{ field: 'id', filterable: true }]),
          (model) => model.setColumns([{ field: 'name', filterable: true }]),
        ],
      ];

    for (const [change, apply, restore] of changes) {
      it(`closes for good when its column is ${change}`, () => {
        const { model, editor } = setup();
        editor.open('name');

        apply(model);
        expect(openColumn(editor)).to.be.undefined;

        restore(model);
        expect(openColumn(editor)).to.be.undefined;
      });
    }

    it('follows the current column configuration', () => {
      const { model, editor } = setup();
      editor.open('id');

      model.patchColumns([{ field: 'id', header: 'ID' }]);

      expect(editor.state.open?.column.header).to.equal('ID');
    });
  });

  describe('state', () => {
    it('stays the same object when nothing it shows changed', () => {
      const { model, editor } = setup();
      editor.open('name');
      const state = editor.state;

      model.sort([{ key: 'name', direction: 'ascending' }], 'replace');

      expect(editor.state).to.equal(state);
    });

    const changes: [string, (context: Context) => void][] = [
      ['the session', ({ editor }) => editor.next()],
      [
        'the filters',
        ({ model }) => model.filter([{ key: 'id', condition: 'equals', searchTerm: 1 }], 'append'),
      ],
      ['the columns', ({ model }) => model.patchColumns([{ field: 'id', width: '100px' }])],
    ];

    for (const [part, change] of changes) {
      it(`is a new object, with the same actions, when ${part} changed`, () => {
        const context = setup();
        context.editor.open('name');
        const state = context.editor.state;

        change(context);

        expect(context.editor.state).not.to.equal(state);
        expect(context.editor.state.actions).to.equal(context.editor);
      });
    }

    it('lists the new entries when the filters are set again to equal values', () => {
      const { model, editor } = setup();
      const expressions: FilterExpression<Item>[] = [
        { key: 'name', condition: 'contains', searchTerm: 'a' },
      ];
      model.filter(expressions, 'replace');
      editor.open('name');
      const [before] = shown(editor, 'name');

      model.filter(expressions, 'replace');
      const [after] = shown(editor, 'name');

      expect(after === before, 'still lists the replaced entry').to.be.false;
      expect(model.has(after), 'lists a stored entry').to.be.true;
    });

    it('is frozen, with its session, draft and entry lists', () => {
      const { model, editor } = setup();
      model.filter([{ key: 'name', condition: 'contains', searchTerm: 'a' }], 'append');
      editor.open('name');
      const { state } = editor;

      expect(Object.isFrozen(state)).to.be.true;
      expect(Object.isFrozen(state.open)).to.be.true;
      expect(Object.isFrozen(state.open?.draft)).to.be.true;
      expect(Object.isFrozen(state.entries.get('name'))).to.be.true;
    });

    it('lists resolved entries per column, in order', () => {
      const { model, editor } = setup();
      const warn = sinon.stub(console, 'warn');

      model.filter(
        [
          { key: 'name', condition: 'contains', searchTerm: 'a' },
          { key: 'name', condition: 'greaterThan', searchTerm: 'x' } as any,
          { key: 'name', condition: 'endsWith', searchTerm: 'b' },
        ],
        'append'
      );
      warn.restore();

      expect(shown(editor, 'name').map((entry) => entry.expression.searchTerm)).to.eql(['a', 'b']);
    });

    it('calls onChange for session changes only', () => {
      const { model, editor, onChange } = setup();
      model.filter([{ key: 'name', condition: 'contains', searchTerm: 'a' }], 'append');

      editor.open('name');
      editor.removeAll();

      expect(onChange.callCount).to.equal(1);
    });
  });
});
