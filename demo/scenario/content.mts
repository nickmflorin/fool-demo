export type Author = 'peer' | 'presenter';

export interface LabelSpec {
  readonly color: string;
  readonly description: string;
  readonly name: string;
}

export interface IssueSpec {
  readonly author: Author;
  readonly body: string;
  /**
   * The issue this one builds on, which the seed files first and names by its number in this one's
   * text.
   */
  readonly dependsOn?: IssueSpec;
  readonly key: string;
  readonly labels: readonly string[];
  readonly title: string;
}

export const ScenarioRepositoryName = 'fool-demo';

export const PeerLogin = 'nicksfriend-ai';

/**
 * Defines the classic-token scopes that let the teammate's token write to the repository.
 */
export const WriteScopes: readonly string[] = ['public_repo', 'repo'];

export const BaseTag = 'seed-base';

export const MainBranch = 'main';

/**
 * Defines the label that keeps an issue, a pull request and its head branch out of a reset.
 */
export const KeepLabel = 'keep';

export const Milestone = Object.freeze({
  description: 'The upkeep work on the pantry: reorder rules, expiry, units and the API.',
  title: 'Pantry upkeep',
});

export const Labels: readonly LabelSpec[] = [
  { color: '0e8a16', description: 'Specified well enough to pick up', name: 'ready' },
  { color: 'd93f0b', description: 'Needs a design decision first', name: 'needs-design' },
  { color: 'd73a4a', description: 'Something does not work as documented', name: 'bug' },
  { color: '1d76db', description: 'New behavior', name: 'feature' },
];

const ExtractStockLevel: IssueSpec = {
  author: 'presenter',
  body: `## Why

Whether an item is out of stock, running low or fine is a rule about the pantry, but nothing in the
pantry package answers it. Each client that wants to show it has to work it out for itself, and two
clients can disagree about the same item.

## Expected

- The pantry package says what an item's stock level is: out of stock, running low, or fine.
- An item with no stock at all is out of stock, whatever its threshold is, a threshold of zero
  included.
- An item that has stock and needs reordering is running low.
- Any other item is fine.
- The answer also carries the stock as the text people already see, such as \`1.5 kg\`.

## Done when

- Other packages can use it, and specs cover all three levels and an item with no stock and a
  threshold of zero.
- The package's reference page describes it.`,
  key: 'extract-stock-level',
  labels: ['feature', 'ready'],
  title: "Extract an item's stock level into the pantry package",
};

const AllIssues: readonly IssueSpec[] = [
  {
    author: 'presenter',
    body: `## What happens

An item whose stock is exactly at its threshold is not flagged for reorder. The package README says
"an item at or below its threshold needs reordering", but \`needsReorder\` in
\`packages/pantry/src/reorder.mts\` only answers true strictly below it, so the item is missing from
\`Pantry.lowStock()\` and from \`GET /low-stock\`, and \`reorderQuantityOf\` orders nothing for it.

The boundary is also missed across units. Stock of \`1001 g\` against a threshold of \`1.001 kg\` is
the same amount, yet the conversion to grams yields \`1000.9999999999999\`, so the stock reads as
above the threshold. For the same reason \`reorderQuantityOf\` returns \`1501.9999999999998\` for
\`500 g\` of stock against that threshold, where the order should be \`1502\`.

## Expected

1. \`needsReorder\` is true when the stock equals the threshold, in one unit (\`25 count\` against
   \`25 count\`) and across units of one dimension (\`1001 g\` against \`1.001 kg\`, and
   \`1.001 kg\` against \`1001 g\`).
2. \`reorderQuantityOf\` returns the threshold's amount for an item exactly at its threshold: \`25\`
   for the first case above and \`1001\` for the second.
3. \`reorderQuantityOf\` returns a quantity free of conversion error: exactly \`1502\` for \`500 g\`
   of stock against a threshold of \`1.001 kg\`.
4. Nothing changes for an item above or below its threshold in the existing specs.

## Approach

Round the converted threshold to six decimal places inside \`reorder.mts\`, and use that one value
both for the comparison in \`needsReorder\` and for the arithmetic in \`reorderQuantityOf\`. Leave
\`convert\` and \`compare\` in \`@larder/units\` as they are: other callers rely on them.

## Done when

- \`packages/pantry/tests/reorder.test.mts\` pins each case under Expected with an exact assertion.
- \`services/api\` lists an item at its threshold under \`GET /low-stock\`, with a spec.`,
    key: 'low-stock-boundary',
    labels: ['bug', 'ready'],
    title: 'An item exactly at its threshold is not flagged for reorder',
  },
  {
    author: 'presenter',
    body: `## Why

Suppliers sell by the case, and every item already records its \`caseSize\`.
\`reorderQuantityOf\` in \`packages/pantry/src/reorder.mts\` ignores it and returns the bare
shortfall, so the suggested order for eggs can be \`7\` when they only come in cases of \`12\`.

## Expected

\`reorderQuantityOf\` returns the shortfall rounded up to a whole number of cases, where a case is
\`caseSize\` in the unit the stock is held in:

| Stock      | Threshold  | Case size | Shortfall | Order |
| ---------- | ---------- | --------- | --------- | ----- |
| \`5 count\`  | \`6 count\`  | 12        | 7         | 12    |
| \`0 count\`  | \`12 count\` | 12        | 24        | 24    |
| \`0 count\`  | \`13 count\` | 12        | 26        | 36    |
| \`0.5 kg\`   | \`1 kg\`     | 1         | 1.5       | 2     |
| \`20 count\` | \`6 count\`  | 12        | none      | 0     |

- An item that does not need reordering still returns \`0\`.
- A shortfall that is already a whole number of cases is returned unchanged, never bumped to the
  next case.

## Done when

- \`packages/pantry/tests/reorder.test.mts\` pins every row of the table.
- The existing specs that assert a fractional order are updated to the rounded value.
- The package's reference page says the order is a whole number of cases.`,
    key: 'reorder-case-size',
    labels: ['feature', 'ready'],
    title: 'Round the reorder quantity up to the case size',
  },
  {
    author: 'presenter',
    body: `## Why

\`GET /low-stock\` says which items are running low, but not how much to buy or what it will cost.
Anyone shopping from it works out the order by hand.

## Expected

A new route, \`GET /shopping-list\`, in \`services/api\`:

- It answers \`200\` with \`{ "lines": [...], "total": "<money>" }\`.
- There is one line per item that needs reordering, sorted by name, and no line for any other item.
- Each line is \`{ "id", "name", "quantity", "unit", "lineTotal" }\`, where \`quantity\` is
  \`reorderQuantityOf\` for the item, \`unit\` is the unit its stock is held in, and
  \`lineTotal\` is the quantity at the item's \`unitPrice\`, formatted with \`format\` from
  \`@larder/units\`.
- \`total\` is the formatted sum of the lines, and \`"$0.00"\` for a pantry with nothing to order.
- Every item in one pantry is priced in one currency. A pantry that mixes currencies answers \`400\`
  with \`{ "error": "..." }\`.

## Done when

- The handler sits beside the others in \`services/api/src/handlers.mts\` and is routed in
  \`server.mts\`.
- Handler and server specs cover a pantry with several low items, one with none, and the mixed
  currency case.
- The routes table on the service's reference page lists the new route.`,
    key: 'shopping-list-endpoint',
    labels: ['feature', 'ready'],
    title: 'Add a shopping list endpoint to the API',
  },
  {
    author: 'presenter',
    body: `## Why

Recipes and packaging from the United States give mass in ounces. \`@larder/units\` converts
between grams and kilograms only, so those amounts are converted by hand before they are entered.

## Expected

- \`Unit\` in \`packages/units/src/quantity.mts\` gains \`'oz'\`, in the \`mass\` dimension, at
  \`28.349523125\` grams to the ounce (the international avoirdupois ounce).
- \`convert\` goes both ways and through kilograms: \`100 g\` is \`3.527396...\` ounces,
  \`16 oz\` is \`453.59237 g\`, and \`1 kg\` is \`35.27396...\` ounces.
- \`add\`, \`subtract\` and \`compare\` accept ounces against grams and kilograms, and converting
  ounces to a volume or a count still throws \`UnitMismatchError\`.
- \`formatQuantity\` renders \`{ amount: 8, unit: 'oz' }\` as \`8 oz\`.
- The API accepts \`"unit": "oz"\` on restock and consume.

## Done when

- \`packages/units/tests/quantity.test.mts\` pins the conversions above to at least six decimal
  places.
- \`services/api\` has a spec that restocks an item held in grams with an amount in ounces.
- The package's reference page lists the new unit.`,
    key: 'grams-to-ounces',
    labels: ['feature', 'ready'],
    title: 'Convert grams to ounces',
  },
  {
    author: 'presenter',
    body: `## Why

Larder holds one pantry. People who share a flat, or who keep a second pantry at a cabin, want
their own stock, thresholds and shopping lists without seeing each other's.

## What is open

This needs a design before anyone builds it. The questions that have no answer yet:

1. **Identity.** What names a household, and where does a request say which one it means: a path
   segment, a header, or a subdomain?
2. **Ownership.** Is an item owned by one household, or can two households share one item with
   separate stock?
3. **The API.** Do the existing routes move under \`/households/:id\`, and what do the old paths
   answer during the move?
4. **The command-line tool.** How does \`larder\` choose a household, and what is its default?
5. **Storage.** The service seeds one pantry in memory. Does a household need storage that outlives
   the process before this is worth shipping?

## Done when

A design is written that answers the five questions and is agreed. Implementation issues follow
from it; nothing is built under this issue.`,
    key: 'multi-household',
    labels: ['feature', 'needs-design'],
    title: 'Support several households in one pantry',
  },
  {
    author: 'peer',
    body: `## Why

Forty-five cents shows as \`$0.45\` everywhere. On a price label or a receipt line, an amount under
one major unit reads better in the minor unit: \`45¢\`.

## Expected

- There is a way to show an amount of money that uses the minor unit for anything under one major
  unit: \`45¢\` for US dollars, \`99p\` for pounds and \`45c\` for euros.
- A negative amount keeps its sign in front, as in \`-45¢\`.
- Zero shows in the minor unit: \`0¢\`, \`0p\` or \`0c\`.
- An amount of one major unit or more, such as \`$1.00\` or \`-$12.50\`, looks exactly as it does
  today.
- Nothing that shows money today changes.

## Done when

- The API and the command-line tool could both use it, though neither has to yet.
- Specs cover each currency, a negative amount, zero, and exactly one major unit.
- The units package's reference page describes it.`,
    key: 'money-minor-units',
    labels: ['feature', 'ready'],
    title: 'Format amounts under one major unit in minor units',
  },
  {
    author: 'peer',
    body: `## Why

The pantry can say what has already expired. To plan meals we need the step before that: what is
about to expire, so it gets used first.

## Expected

- For a given day and a number of days, the pantry lists the items that expire within that window.
- Both ends of the window count. From \`2026-03-01\` and for \`7\` days, an item that expires on
  \`2026-03-01\` is listed, and so is one that expires on \`2026-03-08\`. One that expires on
  \`2026-03-09\` is not.
- An item with no expiry date is never listed, and neither is one that had already expired on the
  given day.
- The window is right across the end of a month and the end of a year.
- The items come in the order the pantry already lists them in.
- The same question can be asked about a single item.

## Done when

- Specs cover the first and the last day of the window, the day after it, an item with no expiry
  date, an expired item, and a window that crosses into the next month.
- The pantry package's reference page describes it.`,
    key: 'expiry-window',
    labels: ['feature', 'ready'],
    title: 'List the items that expire within a number of days',
  },
  {
    author: 'peer',
    body: `## Why

A client that lines prices up in a column, or styles the currency symbol apart from the number, has
to take the formatted text apart again. The code that formats the money already knows the parts.

## Expected

- Formatting an amount of money gives back three things: the full text as it is today, the currency
  symbol, and the number.
- The full text keeps its sign, as in \`-$2.50\`. The number has no sign, as in \`2.50\`.
- This replaces what formatting money gives back today, so there is one way to do it and not two.
- What the API answers and what the command-line tool prints do not change.

## Done when

- Everything in the repository that formats money uses the new result.
- Specs cover all three currencies, a negative amount and zero.
- The units package's reference page describes the parts.`,
    key: 'money-format-parts',
    labels: ['feature', 'ready'],
    title: 'Expose formatted money as its parts',
  },
  ExtractStockLevel,
  {
    author: 'presenter',
    body: `## Why

A client of the API can see whether an item needs reordering. It cannot tell an item that is running
low from one that has run out without reading the stock text.

## Expected

- Every item the API returns also says its stock status, in a field named \`stockStatus\`: \`ok\`,
  \`low\` or \`out\`.
- The status always agrees with the pantry package's own answer. The API does not decide it a second
  time.
- Every field an item has today keeps its name and its value.

## Done when

- Specs cover an item of each status, in the list of items and on its own.
- The API's reference page names the new field.`,
    dependsOn: ExtractStockLevel,
    key: 'api-stock-level',
    labels: ['feature', 'ready'],
    title: 'Report the stock status from the API',
  },
];

const BlockLine = /^(?:[-*] |\d+\. |\||#)/;

/**
 * Joins the lines of each paragraph and list item of a markdown text into one.
 *
 * GitHub renders a line break inside a paragraph of an issue as a break, so text wrapped for this
 * file would reach the page as ragged lines.
 */
const unwrapped = (markdown: string): string =>
  markdown
    .split('\n\n')
    .map(block =>
      block
        .split('\n')
        .reduce<string[]>((lines, line) => {
          const previous = lines.at(-1);
          return previous === undefined || BlockLine.test(line.trim())
            ? [...lines, line.trimEnd()]
            : [...lines.slice(0, -1), `${previous} ${line.trim()}`];
        }, [])
        .join('\n'),
    )
    .join('\n\n');

export const Issues: readonly IssueSpec[] = AllIssues.map(issue => ({
  ...issue,
  body: unwrapped(issue.body),
}));
