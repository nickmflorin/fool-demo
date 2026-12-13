/**
 * Describes what the planning skill finds for an issue before anything is written.
 */
export interface WorkPlan {
  /**
   * What behaves differently afterwards.
   */
  change: string;
  /**
   * What each file will do and why, by its path: the source first, then the specs.
   */
  files: Readonly<Record<string, string>>;
  outOfScope: string;
}

/**
 * Defines the plan for each issue of the shared board, by the issue's key.
 */
export const WorkPlans: Readonly<Partial<Record<string, WorkPlan>>> = {
  'api-stock-level': {
    change: 'The API says whether each item is out, low or fine.',
    files: {
      'services/api/src/serialize.mts':
        "send each item's stock status, taken from the pantry package so the two never disagree",
      'services/api/tests/handlers.test.mts': 'the status in a full response',
      'services/api/tests/serialize.test.mts': 'one item that is out, one low and one fine',
    },
    outOfScope: 'how the status is worked out',
  },
  'expiry-window': {
    change: 'The pantry lists the items that expire within a number of days.',
    files: {
      'packages/pantry/src/expiry.mts':
        'say whether a date falls in the window, counting its first and last day',
      'packages/pantry/src/pantry.mts': 'list the items whose date does',
      'packages/pantry/tests/expiry.test.mts':
        'the first and last day, the day after, and an item with no date',
    },
    outOfScope: 'showing the list in the API or the command line',
  },
  'extract-stock-level': {
    change: 'One place says whether an item is out, low or fine.',
    files: {
      'packages/pantry/src/index.mts': 'share it, so the API can use it next',
      'packages/pantry/src/stock-level.mts': 'work the level out from the stock and threshold',
      'packages/pantry/tests/stock-level.test.mts': 'one item for each level',
    },
    outOfScope: 'the API, which has an issue of its own',
  },
  'grams-to-ounces': {
    change: 'A quantity can be given in ounces and converted to grams and back.',
    files: {
      'packages/units/src/quantity.mts': 'add ounces beside grams and kilograms',
      'packages/units/tests/quantity.test.mts': '16 ounces to grams and back, and a mixed sum',
      'services/api/src/handlers.mts': 'accept "oz" when an item is restocked',
    },
    outOfScope: 'pounds',
  },
  'low-stock-boundary': {
    change: 'An item exactly at its threshold counts as low, as the documentation promises.',
    files: {
      'packages/pantry/src/reorder.mts': 'compare with "at or below", and change nothing else',
      'packages/pantry/tests/pantry.test.mts': 'the item in the list of what to reorder',
      'packages/pantry/tests/reorder.test.mts': 'just below, exactly at and just above',
      'services/api/tests/server.test.mts': 'the item at its threshold in the API',
    },
    outOfScope: 'how much to order, which is the case size issue',
  },
  'money-format-parts': {
    change: 'The symbol and the number of an amount can be had on their own.',
    files: {
      'clis/larder/src/commands/list.mts': 'line the prices up with them',
      'packages/units/src/index.mts': 'share the parts',
      'packages/units/src/money.mts': 'return the parts, and build the text from them',
      'packages/units/tests/money.test.mts': 'every currency',
      'services/api/src/serialize.mts': 'send the parts beside the text',
    },
    outOfScope: 'new currencies',
  },
  'money-minor-units': {
    change: 'An amount under one dollar reads in cents, so 45 cents is "45¢".',
    files: {
      'packages/units/src/money.mts': 'format small amounts so, with pence and euro cents alike',
      'packages/units/tests/money.test.mts': 'each currency, zero, 99 cents and one dollar',
    },
    outOfScope: 'amounts of one dollar and more, which stay as they are',
  },
  'reorder-case-size': {
    change: 'An order is rounded up to whole cases, as suppliers sell them.',
    files: {
      'packages/pantry/src/reorder.mts': 'round up, and leave a whole number of cases as it is',
      'packages/pantry/tests/reorder.test.mts': 'a part case, an exact case, and no order',
    },
    outOfScope: 'the price of an order',
  },
  'shopping-list-endpoint': {
    change: 'GET /shopping-list answers with what to buy and how much.',
    files: {
      'packages/units/src/money.mts': 'add up the line totals before rounding',
      'services/api/src/handlers.mts': 'list each item that is low, with its quantity and price',
      'services/api/src/server.mts': 'serve it at /shopping-list',
      'services/api/tests/handlers.test.mts': 'several low items, and a full pantry',
      'services/api/tests/server.test.mts': 'the answer at the new address',
    },
    outOfScope: 'sending the list anywhere',
  },
};
