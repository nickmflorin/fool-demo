/**
 * Describes the plan an agent puts to its developer before it writes anything.
 */
export interface WorkPlan {
  /**
   * What changes and why, a step at a time, each with the file it lands in.
   */
  steps: readonly string[];
  testing: string;
}

/**
 * Defines the plan for each issue of the shared board, by the issue's key.
 */
export const WorkPlans: Readonly<Partial<Record<string, WorkPlan>>> = {
  'api-stock-level': {
    steps: [
      'Send each item\'s stock status with it, so a client can tell "running low" from "run out" ' +
        'without reading the text (services/api/src/serialize.mts)',
      'Take the stock text from the same place, so the two can never disagree',
    ],
    testing: 'one item that is out, one that is low and one that is fine, through the API',
  },
  'expiry-window': {
    steps: [
      'Answer whether one item expires within a number of days, counting the last day, so it can ' +
        'be used in time (packages/pantry/src/expiry.mts)',
      'List every item inside the window, so a meal can be planned around them ' +
        '(packages/pantry/src/pantry.mts)',
    ],
    testing: 'the first and last day of the window, an expired item and one with no date',
  },
  'extract-stock-level': {
    steps: [
      'Decide "out", "low" or "fine" in one place, because the API and the command line each ' +
        'decide it for themselves today (packages/pantry/src/stock-level.mts)',
      'Share it from the package, so both can use it (packages/pantry/src/index.mts)',
    ],
    testing: 'one item for each of the three levels',
  },
  'grams-to-ounces': {
    steps: [
      'Add ounces beside grams and kilograms, so amounts from American recipes can be entered as ' +
        'they are written (packages/units/src/quantity.mts)',
      'Keep refusing to turn a weight into a volume, since that answer would be wrong',
    ],
    testing: 'known conversions both ways, to six decimal places',
  },
  'low-stock-boundary': {
    steps: [
      'Count an item exactly at its threshold as low, as the documentation already promises ' +
        '(packages/pantry/src/reorder.mts)',
      'Round after converting units, so 1,001 grams and 1.001 kilograms count as the same amount',
    ],
    testing: 'items just below, exactly at and just above the threshold, in grams and kilograms',
  },
  'money-format-parts': {
    steps: [
      'Return the symbol and the number as well as the finished text, so a screen can line ' +
        'prices up (packages/units/src/money.mts)',
      'Move the API and the command line onto the new result, so nothing is left on the old one ' +
        '(services/api/src/serialize.mts, clis/larder/src/commands/list.mts)',
    ],
    testing: 'every currency, and a negative amount',
  },
  'money-minor-units': {
    steps: [
      'Add a second way to write money that shows 45 cents as "45¢", which reads better on a ' +
        'price label (packages/units/src/money.mts)',
      'Leave the existing format alone, so nothing that uses it changes',
    ],
    testing: 'each currency, zero, a negative amount and exactly one dollar',
  },
  'reorder-case-size': {
    steps: [
      'Round each order up to whole cases, because suppliers only sell by the case ' +
        '(packages/pantry/src/reorder.mts)',
      'Leave an order that is already a whole number of cases as it is, so nobody buys one too ' +
        'many',
    ],
    testing: "every row of the issue's table, from no order at all to a part case",
  },
  'shopping-list-endpoint': {
    steps: [
      'Build the list from the items running low, each with how many to buy and what it costs ' +
        '(services/api/src/handlers.mts)',
      'Add up the prices before rounding, so the total matches the receipt to the cent ' +
        '(packages/units/src/money.mts)',
      'Make it available at a new address, /shopping-list (services/api/src/server.mts)',
    ],
    testing: 'several low items, none at all, and prices in two currencies, which is refused',
  },
};
