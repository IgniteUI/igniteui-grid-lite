import type { FilterExpression } from '../../src/operations/filter/types.js';
import type { TestData } from './test-data.js';

/** Matches no test record. */
export const NO_MATCH: FilterExpression<TestData> = {
  key: 'name',
  condition: 'contains',
  searchTerm: 'zzz',
};

const OVERLAY_STATES = ['loading', 'empty', 'no-matches'];

/** The body overlay states `grid` matches, e.g. `:state(empty)`. */
export function overlayStates(grid: Element): string[] {
  return OVERLAY_STATES.filter((state) => grid.matches(`:state(${state})`));
}

/** Slots a `div` with `text` into `host` as `slot`. */
export function slotText(host: HTMLElement, slot: string, text: string): void {
  const element = document.createElement('div');
  element.slot = slot;
  element.textContent = text;
  host.append(element);
}
