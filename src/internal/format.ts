import { isDefined } from './is-defined.js';
import type { ColumnConfiguration, Keys } from './types.js';
import { resolveFieldValue } from './utils.js';

type CellFormat<T> = (value: unknown, record: T) => string;

/** The text a cell of `field` shows for `record`. */
export type CellText<T> = (field: Keys<T>, record: T) => string;

/** Per options object: a patched column keeps it, so no repeated warning. */
const warned = new WeakSet<Intl.NumberFormatOptions>();

/** `null`/`undefined` → '', as Lit renders them. */
function toText(value: unknown): string {
  return isDefined(value) ? String(value) : '';
}

function warnOnce(options: Intl.NumberFormatOptions, message: string): void {
  if (warned.has(options)) {
    return;
  }

  warned.add(options);
  // biome-ignore lint/suspicious/noConsole: the options are user input that silently do nothing
  console.warn(message);
}

/** `toText` when `Intl` rejects the options, e.g. `{ style: 'currency' }` without `currency`. */
function numberFormat<T>(
  options: Intl.NumberFormatOptions,
  locale: string | undefined,
  field: Keys<T>
): CellFormat<T> {
  try {
    const intl = new Intl.NumberFormat(locale, options);

    // Intl shows `null` as '0' and `undefined` as 'NaN'.
    return (value) => (isDefined(value) ? intl.format(value as number) : '');
  } catch (error) {
    warnOnce(
      options,
      `Invalid 'formatOptions' on the column '${String(field)}': ${(error as Error).message}. ` +
        'The cells show the raw value.'
    );
    return toText;
  }
}

/** `formatter` > `formatOptions` (number columns only) > the raw value as text. */
function cellFormat<T extends object>(
  { formatter, formatOptions, dataType, field }: ColumnConfiguration<T>,
  locale?: string
): CellFormat<T> {
  // Owns `null` too, e.g. '—'.
  if (formatter) {
    return formatter as CellFormat<T>;
  }

  if (!formatOptions) {
    return toText;
  }

  if (dataType !== 'number') {
    warnOnce(
      formatOptions,
      `'formatOptions' apply to 'number' columns only. Ignored on the '${dataType}' column '${String(field)}'.`
    );
    return toText;
  }

  return numberFormat(formatOptions, locale, field);
}

/**
 * The cell text of `columns` in `locale`. Unknown fields show the raw value. See `format.spec.md`.
 *
 * @example
 * ```typescript
 * const text = createCellText([{ field: 'price', dataType: 'number', formatOptions: { style: 'currency', currency: 'USD' } }], 'en-US');
 * text('price', { price: 1200 }); // '$1,200.00'
 * ```
 */
export function createCellText<T extends object>(
  columns: ColumnConfiguration<T>[],
  locale?: string
): CellText<T> {
  const formats = new Map<Keys<T>, CellFormat<T>>(
    columns.map((column) => [column.field, cellFormat(column, locale)])
  );

  return (field, record) =>
    (formats.get(field) ?? toText)(resolveFieldValue(record, field), record);
}
