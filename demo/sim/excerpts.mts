/**
 * Defines a few of the lines each issue changes, by its key and the file, as the change first
 * stands. Where a run plants a defect in the work, these lines have it.
 */
export const IssueExcerpts: Readonly<
  Partial<Record<string, Readonly<Partial<Record<string, readonly string[]>>>>>
> = {
  'api-stock-level': {
    'services/api/src/serialize.mts': [
      '   id: item.id,',
      '+  stockLevel: stockLevelOf(item),',
      '   unitPrice: format(item.unitPrice),',
    ],
    'services/api/tests/handlers.test.mts': ["+      { id: 'flour', stockLevel: 'low' },"],
    'services/api/tests/serialize.test.mts': [
      "+    ['an empty shelf', quantity(0, 'kg'), 'out'],",
      "+    ['below the threshold', quantity(0.5, 'kg'), 'low'],",
    ],
  },
  'expiry-window': {
    'packages/pantry/src/expiry.mts': [
      '+export const expiresWithin = (item: PantryItem, today: string, days: number): boolean =>',
      '+  item.expiresOn !== undefined && daysBetween(today, item.expiresOn) < days;',
    ],
    'packages/pantry/src/pantry.mts': [
      '+  expiringWithin(days: number, today: string): readonly PantryItem[] {',
      '+    return this.#items.filter(item => expiresWithin(item, today, days));',
      '+  }',
    ],
    'packages/pantry/tests/expiry.test.mts': [
      "+  it('lists nothing without an expiry date', () => {",
      "+    expect(expiresWithin(Salt, '2026-06-01', 7)).toBe(false);",
    ],
  },
  'extract-stock-level': {
    'packages/pantry/src/index.mts': ["+export { stockLevelOf } from './stock-level.mts';"],
    'packages/pantry/src/stock-level.mts': [
      '+export const stockLevelOf = (item: PantryItem): StockLevel =>',
      "+  needsReorder(item) ? 'low' : 'ok';",
    ],
    'packages/pantry/tests/stock-level.test.mts': [
      "+    ['an empty shelf', quantity(0, 'kg'), 'out'],",
      "+    ['well stocked', quantity(5, 'kg'), 'ok'],",
    ],
  },
  'grams-to-ounces': {
    'packages/units/src/quantity.mts': [
      "-export type Unit = 'g' | 'kg';",
      "+export type Unit = 'g' | 'kg' | 'oz';",
      '+const GramsPerOunce = 28.349523125;',
    ],
    'packages/units/tests/quantity.test.mts': [
      "+    ['16 oz', quantity(16, 'oz'), 'g', 453.59237],",
      "+    ['back again', quantity(453.59237, 'g'), 'oz', 16],",
    ],
    'services/api/src/handlers.mts': [
      "-const Units = ['g', 'kg'];",
      "+const Units = ['g', 'kg', 'oz'];",
    ],
  },
  'low-stock-boundary': {
    'packages/pantry/src/reorder.mts': [
      '-  compare(item.stock, item.threshold) < 0;',
      '+  compare(item.stock, item.threshold) <= 0;',
    ],
    'packages/pantry/tests/pantry.test.mts': [
      "+    expect(pantry.toReorder().map(({ id }) => id)).toContain('flour');",
    ],
    'packages/pantry/tests/reorder.test.mts': [
      "+    ['stock at the threshold', { ...Item, stock: quantity(1, 'kg') }, true],",
      "+    ['a threshold of zero', { ...Item, threshold: quantity(0, 'kg') }, false],",
    ],
    'services/api/tests/server.test.mts': ["+      { id: 'flour', needsReorder: true },"],
  },
  'money-format-parts': {
    'clis/larder/src/commands/list.mts': [
      '-  return [item.name, format(item.unitPrice)];',
      '+  const { number, symbol } = formatParts(item.unitPrice);',
      '+  return [item.name, symbol, number];',
    ],
    'packages/units/src/index.mts': ["+export { formatParts } from './money.mts';"],
    'packages/units/src/money.mts': [
      '+export const formatParts = (value: Money): MoneyParts => ({',
      '+  number: (Math.abs(value.minor) / 100).toFixed(2),',
      '+  symbol: CurrencySymbols[value.currency],',
      '+});',
    ],
    'packages/units/tests/money.test.mts': [
      "+    ['EUR', '€', '2.50'],",
      "+    ['GBP', '£', '2.50'],",
    ],
    'services/api/src/serialize.mts': ['+  priceParts: formatParts(item.unitPrice),'],
  },
  'money-minor-units': {
    'packages/units/src/money.mts': [
      '+  if (value.minor > 0 && value.minor < 100) {',
      '+    return String(value.minor) + MinorSymbols[value.currency];',
      '+  }',
    ],
    'packages/units/tests/money.test.mts': [
      "+    ['99 cents', money(99, 'USD'), '99¢'],",
      "+    ['one dollar', money(100, 'USD'), '$1.00'],",
    ],
  },
  'reorder-case-size': {
    'packages/pantry/src/reorder.mts': [
      '-  return shortfall;',
      '+  return Math.floor(shortfall / item.caseSize) * item.caseSize;',
    ],
    'packages/pantry/tests/reorder.test.mts': [
      "+    ['an exact number of cases', { ...Item, caseSize: 6 }, 12],",
      "+    ['no order', { ...Item, stock: quantity(9, 'kg') }, 0],",
    ],
  },
  'shopping-list-endpoint': {
    'packages/units/src/money.mts': [
      '+export const totalOf = (lines: readonly PricedLine[], currency: Currency): Money =>',
      '+  money(lines.reduce((sum, line) => sum + lineTotal(line).minor, 0), currency);',
    ],
    'services/api/src/handlers.mts': [
      '+export const shoppingList = (pantry: Pantry): ShoppingList => ({',
      '+  lines: pantry.items.map(toShoppingLine),',
      '+});',
    ],
    'services/api/src/server.mts': ["+  '/shopping-list': shoppingList,"],
    'services/api/tests/handlers.test.mts': [
      "+  it('lists what is running low, with how much to buy', () => {",
      '+    expect(shoppingList(pantry).lines).toStrictEqual([Flour, Rice]);',
    ],
    'services/api/tests/server.test.mts': ["+  it('answers GET /shopping-list', async () => {"],
  },
};

/**
 * Defines the lines that answer a review comment, by its title.
 */
export const CommentExcerpts: Readonly<Partial<Record<string, readonly string[]>>> = {
  'amount drops the sign': ['+ * A negative amount keeps its sign, before the symbol.'],
  'bare Error on a lookup miss': [
    "-    throw new Error('no such item');",
    "+    throw new PantryError('unknown-item', { id });",
  ],
  'boundary has no spec': ["+    ['exactly at the boundary', AtBoundary, true],"],
  'cast instead of a guard': [
    '-  return value as Quantity;',
    '+  return isQuantity(value) ? value : miss(value);',
  ],
  'compares before converting units': [
    '-  return left.amount - right.amount;',
    '+  return left.amount - convert(right, left.unit).amount;',
  ],
  'date cast as unknown as number': [
    '-  const left = (expiresOn as unknown as number) - today;',
    '+  const left = daysBetween(today, expiresOn);',
  ],
  'empty input returns undefined': ['-  return total;', '+  return total ?? 0;'],
  'export StockStatus too': [
    "-export type { StockLevel } from './stock-level.mts';",
    "+export type { StockLevel, StockStatus } from './stock-level.mts';",
  ],
  'file name too generic': [
    "-import { roundUp } from './utils.mts';",
    "+import { roundUp } from './rounding.mts';",
  ],
  'four positional arguments': [
    '-const lineOf = (name, amount, unit, price) =>',
    '+const lineOf = ({ amount, name, price, unit }: LineOptions) =>',
  ],
  'JSDoc opens with a caption': [
    '- * The stock check.',
    '+ * Checks whether an item is running low.',
  ],
  'last day of the window left out': [
    '-  daysBetween(today, expiresOn) < days',
    '+  daysBetween(today, expiresOn) <= days',
  ],
  'loose assertion': ['-    expect(result).toBeTruthy();', '+    expect(result).toBe(true);'],
  'second currency symbol table': [
    "-const Symbols = { EUR: '€', USD: '$' };",
    "+import { CurrencySymbols } from './currency.mts';",
  ],
  'spec for the last day is skipped': [
    "-  it.skip('includes the last day', () => {",
    "+  it('includes the last day', () => {",
  ],
  'switch is not exhaustive': ['+    default:', '+      return assertNever(unit);'],
  'unclear name `amt`': ['-  const amt = item.stock.amount;', '+  const { amount } = item.stock;'],
};

/**
 * Defines the lines that repair each defect a run plants, by the defect.
 */
export const DefectExcerpts: Readonly<Partial<Record<string, readonly string[]>>> = {
  'case-size-round-down': [
    '-  return Math.floor(shortfall / item.caseSize) * item.caseSize;',
    '+  return Math.ceil(shortfall / item.caseSize) * item.caseSize;',
  ],
  'expiry-window-last-day': [
    '-  item.expiresOn !== undefined && daysBetween(today, item.expiresOn) < days;',
    '+  item.expiresOn !== undefined && daysBetween(today, item.expiresOn) <= days;',
  ],
  'rebase-dropped-sign': [
    '-  return symbol + amount;',
    "+  return (value.minor < 0 ? '-' : '') + symbol + amount;",
  ],
  'rounding-off-by-one': [
    '-  lines.reduce((sum, line) => sum + lineTotal(line).minor, 0)',
    '+  Math.round(lines.reduce((sum, line) => sum + line.amount * line.unitPrice.minor, 0))',
  ],
  'shopping-list-every-item': [
    '-  lines: pantry.items.map(toShoppingLine),',
    '+  lines: pantry.items.filter(needsReorder).map(toShoppingLine),',
  ],
};

/**
 * Defines the lines of a write with none of its own: a page of a plan, a spec, and any other.
 */
export const OtherExcerpts = {
  page: ['+## Goal', '+## Design', '+**Done When**'],
  source: ['-  return items;', '+  return items.filter(isInStock);'],
  spec: ["+  it('keeps what is in stock', () => {", '+    expect(listed).toStrictEqual([Flour]);'],
} as const satisfies Record<string, readonly string[]>;
