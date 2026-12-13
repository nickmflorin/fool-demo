/**
 * Defines a few of the lines a simulated write changes, by the file, as the issue's own change
 * reads.
 */
export const Excerpts: Readonly<Record<string, readonly string[]>> = {
  'clis/larder/src/commands/list.mts': [
    '-  return [item.name, formatMoney(item.unitPrice)];',
    '+  const { amount, symbol } = moneyParts(item.unitPrice);',
    '+  return [item.name, symbol, amount];',
  ],
  'packages/pantry/src/expiry.mts': [
    '+export const expiresWithin = (item: PantryItem, today: string, days: number): boolean =>',
    '+  item.expiresOn !== undefined && daysBetween(today, item.expiresOn) <= days;',
  ],
  'packages/pantry/src/index.mts': ["+export { stockLevelOf } from './stock-level.mts';"],
  'packages/pantry/src/pantry.mts': [
    '+  expiringWithin(days: number, today: string): readonly PantryItem[] {',
    '+    return this.#items.filter(item => expiresWithin(item, today, days));',
    '+  }',
  ],
  'packages/pantry/src/reorder.mts': [
    '-  compare(item.stock, item.threshold) < 0;',
    '+  compare(item.stock, item.threshold) <= 0;',
  ],
  'packages/pantry/src/stock-level.mts': [
    '+export const stockLevelOf = (item: PantryItem): StockLevel =>',
    "+  needsReorder(item) ? 'low' : 'enough';",
  ],
  'packages/pantry/tests/expiry.test.mts': [
    '+  it.each([',
    "+    ['the last day of the window', '2026-06-08', true],",
    "+    ['the day after it', '2026-06-09', false],",
  ],
  'packages/pantry/tests/reorder.test.mts': [
    "+    ['stock at the threshold', { ...Item, stock: quantity(1, 'kg') }, true],",
    "+    ['stock at a threshold in another unit', { ...Item, threshold: HalfKilo }, false],",
  ],
  'packages/units/src/money.mts': [
    '+export const moneyParts = (value: Money): MoneyParts => ({',
    '+  amount: (value.minorUnits / 100).toFixed(2),',
    '+  symbol: SymbolOf[value.currency],',
    '+});',
  ],
  'packages/units/src/quantity.mts': [
    "-export type Unit = 'g' | 'kg';",
    "+export type Unit = 'g' | 'kg' | 'oz';",
    '+const GramsPerOunce = 28.349523125;',
  ],
  'services/api/src/handlers.mts': [
    '-    total: roundMoney(line.total),',
    '+    total: line.total,',
    '+  total: roundMoney(sumMoney(lines)),',
  ],
  'services/api/src/serialize.mts': [
    '   id: item.id,',
    '+  stockLevel: stockLevelOf(item),',
    '   unitPrice: moneyParts(item.unitPrice),',
  ],
};

/**
 * Defines the lines of a write to a file with none of its own: a page of a plan, a spec, and any
 * other.
 */
export const OtherExcerpts = {
  page: ['+## Goal', '+## Design', '+**Done When**'],
  source: ['-  return items;', '+  return items.filter(isInStock);'],
  spec: ["+  it('keeps what is in stock', () => {", '+    expect(listed).toStrictEqual([Flour]);'],
} as const satisfies Record<string, readonly string[]>;
