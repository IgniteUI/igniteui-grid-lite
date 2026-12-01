import './shared/setup.js';
import { getCurrentI18n, setCurrentI18n } from 'igniteui-i18n-core';
import { html, render } from 'lit';
import type { ColumnConfiguration } from '../src/index.js';
import { interactive, NARROW_WIDTH, renderColumn } from './shared/columns.js';
import { createUsers, MAX_SATISFACTION, type User } from './shared/data.js';

/** Formatter, Intl options (property and attribute), grid and global locale. Sort and filter use raw values. */

type Account = User & { balance: number | null; share: number };

/** No grid locale: the grid follows the global one. */
const GLOBAL_LOCALE = 'global';

const LOCALES = ['en-US', 'de-DE', 'fr-FR', 'ja-JP', 'hi-IN'] as const;
const CURRENCIES = ['USD', 'EUR', 'JPY'] as const;

/** Every 7th balance is missing: `formatOptions` shows nothing for `null`. */
const MISSING_BALANCE_EVERY = 7;

/** Balances spread over [-5,000, 15,000): some negative. A prime step scatters them by id. */
const BALANCE_STEP = 7919;
const BALANCE_RANGE = 20_000;
const BALANCE_MIN = -5_000;

const balanceOf = (id: number) =>
  id % MISSING_BALANCE_EVERY === 0 ? null : ((id * BALANCE_STEP) % BALANCE_RANGE) + BALANCE_MIN;

const data: Account[] = createUsers().map((user) => ({
  ...user,
  balance: balanceOf(user.id),
  share: user.satisfaction / MAX_SATISFACTION,
}));

let gridLocale: string = GLOBAL_LOCALE;
let currency: (typeof CURRENCIES)[number] = 'USD';

/** Stable per currency: a new object per draw would re-format every cell. */
const BALANCE_OPTIONS = Object.fromEntries(
  CURRENCIES.map((code) => [code, { style: 'currency', currency: code }])
) as Record<(typeof CURRENCIES)[number], Intl.NumberFormatOptions>;

const AGE_OPTIONS: Intl.NumberFormatOptions = { style: 'unit', unit: 'year', unitDisplay: 'long' };

function columns(): ColumnConfiguration<Account>[] {
  const list: ColumnConfiguration<Account>[] = [
    { field: 'id', header: 'ID', dataType: 'number', width: NARROW_WIDTH },
    { field: 'name' },
    { field: 'age', dataType: 'number', formatOptions: AGE_OPTIONS },
    {
      field: 'balance',
      dataType: 'number',
      formatOptions: BALANCE_OPTIONS[currency],
      // The template wraps the formatted text: negatives in red.
      cellTemplate: ({ value, formattedValue }) =>
        html`<span style=${(value ?? 0) < 0 ? 'color: var(--ig-error-500)' : ''}>
          ${formattedValue}
        </span>`,
    },
    {
      field: 'priority',
      // Filter terms match the raw value: 'high', not 'HIGH'.
      formatter: (value) => value.toUpperCase(),
    },
    {
      field: 'subscribed',
      dataType: 'boolean',
      formatter: (value) => (value ? 'Yes' : 'No'),
    },
  ];

  return list.map(interactive);
}

/** Starts from `<html lang>`, e.g. 'en', which the list may lack. */
function globalLocales(): string[] {
  return [...new Set([getCurrentI18n(), ...LOCALES])];
}

function renderSelect(
  label: string,
  value: string,
  options: readonly string[],
  onChange: (value: string) => void
) {
  return html`
    <igc-select
      outlined
      label=${label}
      value=${value}
      @igcChange=${({ detail }: CustomEvent) => onChange(detail.value)}
    >
      ${options.map((option) => html`<igc-select-item value=${option}>${option}</igc-select-item>`)}
    </igc-select>
  `;
}

function renderControls() {
  return html`
    <div slot="controls">
      ${renderSelect('Grid locale', gridLocale, [GLOBAL_LOCALE, ...LOCALES], (value) => {
        gridLocale = value;
        draw();
      })}
      ${renderSelect(
        'Global locale (setCurrentI18n)',
        getCurrentI18n(),
        globalLocales(),
        (value) => {
          setCurrentI18n(value);
          draw();
        }
      )}
      ${renderSelect('Balance currency', currency, CURRENCIES, (value) => {
        currency = value as typeof currency;
        draw();
      })}
    </div>
  `;
}

function draw() {
  render(
    html`
      <demo-shell>
        ${renderControls()}
        <igc-grid-lite .data=${data} .locale=${gridLocale === GLOBAL_LOCALE ? undefined : gridLocale}>
          ${columns().map(renderColumn)}
          <!-- Declarative: Intl options as a JSON attribute. -->
          <igc-grid-lite-column
            field="share"
            header="Share"
            data-type="number"
            sortable
            filterable
            format-options='{"style":"percent","maximumFractionDigits":1}'
          ></igc-grid-lite-column>
        </igc-grid-lite>
      </demo-shell>
    `,
    document.body
  );
}

draw();
