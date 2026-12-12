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
      "Send each item's stock status with it, so a client can tell running low from run out " +
        '(services/api/src/serialize.mts)',
      "Take it from the pantry package's own answer, so the two can never disagree",
    ],
    testing: 'one item that is out, one that is low and one that is fine, through the API',
  },
  'expiry-window': {
    steps: [
      'List the items that expire within a number of days, counting the first and the last day ' +
        '(packages/pantry/src/pantry.mts)',
      'Leave out an item with no expiry date, since it never goes off ' +
        '(packages/pantry/src/expiry.mts)',
    ],
    testing: 'the first and last day of the window, the day after it, and an item with no date',
  },
  'extract-stock-level': {
    steps: [
      'Say whether an item is out, low or fine in one place (packages/pantry/src/stock-level.mts)',
      'Share it from the package, so the API can use it next (packages/pantry/src/index.mts)',
    ],
    testing: 'one item for each of the three levels',
  },
  'grams-to-ounces': {
    steps: [
      'Add ounces beside grams and kilograms (packages/units/src/quantity.mts)',
      'Accept "oz" when an item is restocked, so an American recipe can be followed as written ' +
        '(services/api/src/handlers.mts)',
    ],
    testing: '16 ounces to grams and back, and a restock in ounces',
  },
  'low-stock-boundary': {
    steps: [
      'Count an item exactly at its threshold as low, as the documentation already promises ' +
        '(packages/pantry/src/reorder.mts)',
      'Change nothing for an item above or below it',
    ],
    testing: 'items just below, exactly at and just above the threshold',
  },
  'money-format-parts': {
    steps: [
      'Give the symbol and the number of an amount on their own, so a screen can line prices up ' +
        '(packages/units/src/money.mts)',
      'Leave the finished text as it is, so nothing that shows money today changes',
    ],
    testing: 'every currency',
  },
  'money-minor-units': {
    steps: [
      'Show an amount under one dollar in cents, so 45 cents reads "45¢", with pence and euro ' +
        'cents the same way (packages/units/src/money.mts)',
      'Keep zero as "$0.00", and everything from "$1.00" up as it is today',
    ],
    testing: 'each currency, zero, 99 cents and exactly one dollar',
  },
  'reorder-case-size': {
    steps: [
      'Round each order up to whole cases, because suppliers only sell by the case ' +
        '(packages/pantry/src/reorder.mts)',
      'Leave an order that is already a whole number of cases as it is, so nobody buys one too ' +
        'many',
    ],
    testing: 'a part case, an exact number of cases, and an item that needs no order',
  },
  'shopping-list-endpoint': {
    steps: [
      'List each item that is running low with how much to buy (services/api/src/handlers.mts)',
      'Answer with it at a new address, /shopping-list (services/api/src/server.mts)',
    ],
    testing: 'several low items, and a full pantry, which gives an empty list',
  },
};
