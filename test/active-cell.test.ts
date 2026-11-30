import { expect } from '@open-wc/testing';
import { type CellArea, nextCell } from '../src/controllers/active-cell.js';
import type { ActiveNode } from '../src/internal/types.js';

type Item = { id: number; name: string; city: string };

const area: CellArea<Item> = { columns: ['id', 'name', 'city'], rows: 4 };

/** `name` hidden. */
const visible: CellArea<Item> = { columns: ['id', 'city'], rows: 4 };

function at(row: number, column: ActiveNode<Item>['column']): ActiveNode<Item> {
  return { row, column };
}

describe('nextCell', () => {
  describe('Rows', () => {
    it('ArrowDown moves one row down', () => {
      expect(nextCell(at(1, 'name'), 'ArrowDown', area)).to.eql(at(2, 'name'));
    });

    it('ArrowDown stops at the last row', () => {
      expect(nextCell(at(3, 'name'), 'ArrowDown', area)).to.eql(at(3, 'name'));
    });

    it('ArrowUp moves one row up', () => {
      expect(nextCell(at(2, 'name'), 'ArrowUp', area)).to.eql(at(1, 'name'));
    });

    it('ArrowUp stops at the first row', () => {
      expect(nextCell(at(0, 'name'), 'ArrowUp', area)).to.eql(at(0, 'name'));
    });

    it('Home moves to the first row', () => {
      expect(nextCell(at(2, 'city'), 'Home', area)).to.eql(at(0, 'city'));
    });

    it('End moves to the last row', () => {
      expect(nextCell(at(1, 'city'), 'End', area)).to.eql(at(3, 'city'));
    });

    it('A row past the end comes back in range', () => {
      expect(nextCell(at(9, 'id'), 'ArrowUp', area)).to.eql(at(3, 'id'));
      expect(nextCell(at(9, 'id'), 'ArrowRight', area)).to.eql(at(3, 'name'));
      expect(nextCell(at(9, 'name'), 'ArrowLeft', area)).to.eql(at(3, 'id'));
    });

    it('A column not in the area lands on the first', () => {
      expect(nextCell(at(1, 'name'), 'ArrowDown', visible)).to.eql(at(2, 'id'));
      expect(nextCell(at(1, 'name'), 'ArrowUp', visible)).to.eql(at(0, 'id'));
      expect(nextCell(at(1, 'name'), 'Home', visible)).to.eql(at(0, 'id'));
      expect(nextCell(at(1, 'name'), 'End', visible)).to.eql(at(3, 'id'));
    });
  });

  describe('Columns', () => {
    it('ArrowRight moves one column right', () => {
      expect(nextCell(at(1, 'id'), 'ArrowRight', area)).to.eql(at(1, 'name'));
    });

    it('ArrowRight stops at the last column', () => {
      expect(nextCell(at(1, 'city'), 'ArrowRight', area)).to.eql(at(1, 'city'));
    });

    it('ArrowLeft moves one column left', () => {
      expect(nextCell(at(1, 'city'), 'ArrowLeft', area)).to.eql(at(1, 'name'));
    });

    it('ArrowLeft stops at the first column', () => {
      expect(nextCell(at(1, 'id'), 'ArrowLeft', area)).to.eql(at(1, 'id'));
    });

    it('Skips columns not in the area', () => {
      expect(nextCell(at(0, 'id'), 'ArrowRight', visible)).to.eql(at(0, 'city'));
      expect(nextCell(at(0, 'city'), 'ArrowLeft', visible)).to.eql(at(0, 'id'));
    });

    it('A column not in the area lands on the first', () => {
      expect(nextCell(at(2, 'name'), 'ArrowRight', visible)).to.eql(at(2, 'id'));
      expect(nextCell(at(2, 'name'), 'ArrowLeft', visible)).to.eql(at(2, 'id'));
    });
  });

  describe('Nothing active', () => {
    it('ArrowDown lands on row 1, first column', () => {
      expect(nextCell(undefined, 'ArrowDown', area)).to.eql(at(1, 'id'));
    });

    it('ArrowUp lands on row 0, first column', () => {
      expect(nextCell(undefined, 'ArrowUp', area)).to.eql(at(0, 'id'));
    });

    it('ArrowRight lands on row 0, second column', () => {
      expect(nextCell(undefined, 'ArrowRight', area)).to.eql(at(0, 'name'));
    });

    it('Starts on the first column in the area', () => {
      const visible: CellArea<Item> = { columns: ['name', 'city'], rows: 4 };

      expect(nextCell(undefined, 'Home', visible)).to.eql(at(0, 'name'));
    });
  });

  describe('No move', () => {
    it('Other keys', () => {
      expect(nextCell(at(1, 'id'), 'Enter', area)).to.be.undefined;
      expect(nextCell(at(1, 'id'), 'toString', area)).to.be.undefined;
    });

    it('No columns', () => {
      expect(nextCell(at(1, 'id'), 'ArrowDown', { columns: [], rows: 4 })).to.be.undefined;
    });

    it('No rows', () => {
      expect(nextCell(undefined, 'ArrowDown', { columns: ['id'], rows: 0 })).to.be.undefined;
    });
  });

  it('Leaves `from` as it was', () => {
    const from = at(1, 'id');

    nextCell(from, 'ArrowDown', area);
    nextCell(from, 'ArrowRight', area);

    expect(from).to.eql(at(1, 'id'));
  });
});
