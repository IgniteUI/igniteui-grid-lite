export const PAGES = [
  {
    href: 'overview.html',
    title: 'Overview',
    description: 'Every feature on: templates, nested fields, sorting, filtering, resizing.',
  },
  {
    href: 'sorting.html',
    title: 'Sorting',
    description: 'Single and multiple mode, case sensitivity, custom comparer, sort API, events.',
  },
  {
    href: 'filtering.html',
    title: 'Filtering',
    description: 'Operands per type, and/or logic, custom operation, filter API, events.',
  },
  {
    href: 'remote.html',
    title: 'Remote data',
    description: 'Pipeline hooks against a fake server: latency, out-of-order responses, failures.',
  },
  {
    href: 'formatting.html',
    title: 'Formatting',
    description: 'Formatter, Intl options as property and attribute, grid and global locale.',
  },
  {
    href: 'empty.html',
    title: 'Empty state',
    description: 'No records and no matches: built-in text, slotted content, states.',
  },
  {
    href: 'loading.html',
    title: 'Loading',
    description: 'The loading overlay: set by hand, or shown by slow remote hooks.',
  },
  {
    href: 'columns.html',
    title: 'Columns',
    description:
      'Change every column property live, add, remove and reorder columns, auto-generate.',
  },
  {
    href: 'large-data.html',
    title: 'Large data',
    description: 'Up to 1M rows and 50 columns, with render, sort and filter timings.',
  },
  {
    href: 'navigation.html',
    title: 'Navigation',
    description: 'Keyboard navigation, navigateTo, hidden columns, focusable cell content.',
  },
] as const;

/** Keeps the seed when moving between pages. */
export function pageUrl(href: string): string {
  return `${href}${location.search}`;
}
