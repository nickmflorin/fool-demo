export type Author = 'peer' | 'presenter';

export interface LabelSpec {
  readonly color: string;
  readonly description: string;
  readonly name: string;
}

export interface IssueSpec {
  readonly author: Author;
  readonly body: string;
  readonly key: string;
  readonly labels: readonly string[];
  readonly title: string;
}

export interface PullRequestSpec {
  readonly author: Author;
  /**
   * The pull request this one is stacked on, or null where its base is `main`.
   */
  readonly base: null | PullRequestSpec;
  readonly body: string;
  readonly branch: string;
  /**
   * The issue the pull request closes.
   */
  readonly issue: IssueSpec;
  /**
   * The key of the pull request, which is its issue's key as well.
   */
  readonly key: string;
  /**
   * The words a viewer knows the pull request by.
   */
  readonly name: string;
  readonly patch: string;
  readonly title: string;
}

export interface ReviewCommentSpec {
  /**
   * Text found on exactly the line the comment is anchored to.
   */
  readonly anchor: string;
  readonly body: string;
  readonly path: string;
}

export interface PreparedReply {
  readonly body: string;
  /**
   * Matches the review comment the reply answers.
   */
  readonly pattern: RegExp;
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

const StandaloneIssues: readonly IssueSpec[] = [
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
];

const MoneyMinorUnits: PullRequestSpec = {
  author: 'peer',
  base: null,
  body: `## Purpose

Small amounts read badly as a fraction of a major unit on a label or a receipt line.

## Impact

Callers can render an amount under one major unit in the minor unit. Nothing that exists today
changes, so no caller has to move.

## Description

A second money formatter sits beside the first and defers to it for anything of one major unit or
more.

1. A new formatter for amounts under one major unit, for all three currencies.
2. Specs for every currency, the sign, zero and the boundary.
3. The package's reference page lists the new function.`,
  branch: 'feat/money-minor-units',
  issue: {
    author: 'peer',
    body: `## Why

\`format\` in \`@larder/units\` renders forty-five cents as \`$0.45\`. On a price label or a receipt
line, an amount under one major unit reads better in the minor unit: \`45¢\`.

## Expected

A new function, \`formatMinor\`, beside \`format\`:

- An amount under one major unit renders in the currency's minor-unit form: \`45¢\` for US dollars,
  \`99p\` for pounds and \`45c\` for euros.
- A negative amount keeps its sign in front, and zero renders as \`0¢\`.
- An amount of one major unit or more renders exactly as \`format\` renders it.
- \`format\` itself does not change.

## Done when

- The function is exported from the package and covered for every currency, the sign, zero and the
  boundary at exactly one major unit.
- The package's reference page lists it.`,
    key: 'money-minor-units',
    labels: ['feature'],
    title: 'Format amounts under one major unit in minor units',
  },
  key: 'money-minor-units',
  name: 'Money in minor units',
  patch: 'money-minor-units.patch',
  title: 'feat(units): format small amounts in minor units',
};

const ExpiryWindow: PullRequestSpec = {
  author: 'peer',
  base: null,
  body: `## Purpose

Knowing what has expired comes too late to plan around. This adds the step before it: what is about
to expire.

## Impact

The pantry can list the items that expire within a number of days. Nothing that exists today
changes.

## Description

An expiry window on one item, and the pantry's list of the items inside it.

1. A check for whether one item expires inside a window of days.
2. The pantry's list of every item inside the window.
3. Specs for both, and the reference page.`,
  branch: 'feat/expiry-window',
  issue: {
    author: 'peer',
    body: `## Why

\`isExpired\` says what has already gone off. To plan meals we need the step before that: what is
about to expire, so it gets used first.

## Expected

- \`expiresWithin(item, today, days)\` in \`@larder/pantry\` is true when the item has an expiry
  date on or after \`today\` and no later than \`days\` days after it. The last day of the
  window counts: with \`today\` as \`2026-03-01\` and \`days\` as \`7\`, an item expiring on
  \`2026-03-08\` is inside.
- An item with no expiry date is outside every window, and so is one that has already expired.
- \`Pantry.expiringWithin(today, days)\` lists the items inside the window, in the order \`list()\`
  gives.
- \`today\` is passed in as an ISO date, as it is for \`isExpired\`.

## Done when

- Both are exported and covered, the first and the last day of the window included.
- The package's reference page lists them.`,
    key: 'expiry-window',
    labels: ['feature'],
    title: 'List the items that expire within a number of days',
  },
  key: 'expiry-window',
  name: 'Expiry window',
  patch: 'expiry-window.patch',
  title: 'feat(pantry): add an expiry window',
};

const MoneyFormatParts: PullRequestSpec = {
  author: 'peer',
  base: null,
  body: `## Purpose

Callers that lay money out in columns, or style the symbol apart from the number, take the formatted
string apart again. This gives them the parts.

## Impact

The money formatter now returns the text together with its symbol and its number. Every caller in
the API and the command-line tool is updated here, and any other caller has to read the text from
the new result.

## Description

The formatter's result becomes a small record, and its callers read the text from it.

1. The formatter returns the text, the symbol and the unsigned number.
2. The API serializer and the command-line listing read the text.
3. Specs and the reference page follow.`,
  branch: 'feat/money-format-parts',
  issue: {
    author: 'peer',
    body: `## Why

The command-line tool right-aligns prices in a column, and a web client will want to style the
currency symbol apart from the number. Both have to take the string \`format\` returns apart again.

## Expected

\`format\` in \`@larder/units\` returns the parts as well as the text:

- \`text\`: what it returns today, sign included.
- \`symbol\`: the currency symbol.
- \`amount\`: the unsigned number text, such as \`12.50\`.

Every caller in the API and the command-line tool is updated.

## Done when

- The new return type is exported and covered.
- The package's reference page describes it.`,
    key: 'money-format-parts',
    labels: ['feature'],
    title: 'Expose formatted money as its parts',
  },
  key: 'money-format-parts',
  name: 'Formatted money as parts',
  patch: 'money-format-parts.patch',
  title: 'feat(units): return formatted money as parts',
};

const ExtractStockLevel: PullRequestSpec = {
  author: 'presenter',
  base: null,
  body: `## Purpose

Whether an item is out, running low or fine is a pantry rule, and today each client works it out for
itself.

## Impact

The pantry package answers an item's stock level in one place. Nothing uses it yet; the API moves
onto it in the pull request stacked on this one.

## Description

One function that names an item's stock level and renders its stock.

1. The stock level of an item: out, low or fine, with the stock as text.
2. Specs for the three statuses.
3. The reference page lists it.`,
  branch: 'feat/extract-stock-level',
  issue: {
    author: 'presenter',
    body: `## Why

The API decides how to describe an item's stock in its serializer, and the command-line tool
decides again in its own formatter. "Out of stock", "running low" and "fine" are pantry rules, and
they belong in \`@larder/pantry\`, beside \`needsReorder\`.

## Expected

- \`stockLevelOf(item)\` in \`@larder/pantry\` returns \`{ label, status }\`.
- \`status\` is \`'out'\` when there is no stock at all, otherwise \`'low'\` when the item needs
  reordering, otherwise \`'ok'\`.
- \`label\` is the stock as \`formatQuantity\` renders it.

## Done when

- The function and its return type are exported and covered for all three statuses.
- The package's reference page lists it.`,
    key: 'extract-stock-level',
    labels: ['feature'],
    title: "Extract an item's stock level into the pantry package",
  },
  key: 'extract-stock-level',
  name: 'Extract stock level',
  patch: 'extract-stock-level.patch',
  title: 'feat(pantry): extract stock level',
};

const ApiStockLevel: PullRequestSpec = {
  author: 'presenter',
  base: ExtractStockLevel,
  body: `## Purpose

A client cannot tell an item that is running low from one that has run out without parsing text.

## Impact

Every item the API returns now carries its stock status. The existing fields keep their values.

## Description

The serializer takes an item's stock from the pantry package's stock level and adds the status
beside it. This is stacked on the stock level extraction and merges after it.

1. Every serialized item gains its stock status.
2. The stock text comes from the same call.
3. Specs and the reference page follow.`,
  branch: 'feat/api-stock-level',
  issue: {
    author: 'presenter',
    body: `## Why

Clients of the API can read \`needsReorder\` on an item, but cannot tell an item that is running low
from one that has run out without parsing the \`stock\` text.

## Expected

- Every serialized item gains \`stockStatus\`: \`'ok'\`, \`'low'\` or \`'out'\`, taken from
  \`stockLevelOf\` in \`@larder/pantry\`.
- \`stock\` keeps its current text, now taken from the same call.
- No other field changes.

## Depends on

The stock level extraction, which adds \`stockLevelOf\`.

## Done when

- The serializer, handler and server specs pin the new field.
- The service's reference page names it.`,
    key: 'api-stock-level',
    labels: ['feature'],
    title: 'Report the stock status from the API',
  },
  key: 'api-stock-level',
  name: 'Use stock level in the API',
  patch: 'api-stock-level.patch',
  title: 'feat(api): use stock level in the API',
};

export const ReviewBody = 'Two things from a first pass. Happy to look again once CI is green.';

const WrappedReviewComments: readonly ReviewCommentSpec[] = [
  {
    anchor: 'export type { StockLevel }',
    body: `Could we export \`StockStatus\` here as well? The API will want to type its new field,
and without the export it has to reach for \`StockLevel['status']\`, which reads worse and hides
the name we gave the union.`,
    path: 'packages/pantry/src/index.mts',
  },
  {
    anchor: "return 'out';",
    body: `I think this branch is dead code. \`quantity()\` rejects an amount of zero, so
\`item.stock.amount\` can never be \`0\` here and \`'out'\` is unreachable. Can we drop the
\`'out'\` status and this check, and keep the union to \`'low' | 'ok'\`?`,
    path: 'packages/pantry/src/stock-level.mts',
  },
];

export const FixPatch = 'expiry-window-fix.patch';

export const FixCommitMessage = 'fix(pantry): include the last day of the expiry window';

const WrappedReplies: readonly PreparedReply[] = [
  {
    body: `Good catch. The date arithmetic goes through \`Date.parse\` now, so nothing is cast and
the compiler checks every step. Fixed in the commit I just pushed.`,
    pattern: /\bcast\b|as unknown|\bunsafe\b/i,
  },
  {
    body: `You are right, I skipped it when it failed and meant to come back. It is back on and
passing now, in the commit I just pushed.`,
    pattern: /\bskip/i,
  },
  {
    body: `Yes, that was an off-by-one: the last day of the window was left out. The comparison
includes it now, and the spec for that day runs. Fixed in the commit I just pushed.`,
    pattern: /off.by.one|\bboundary\b|last day|<=|\binclusive\b|left out/i,
  },
];

export const FallbackReply =
  'Thanks. I pushed a commit that addresses the review; tell me if this one still stands.';

const BlockLine = /^(?:[-*] |\d+\. |\||#)/;

/**
 * Joins the lines of each paragraph and list item of a markdown text into one.
 *
 * GitHub renders a line break inside a paragraph of an issue, a pull request or a comment as a
 * break, so text wrapped for this file would reach the page as ragged lines.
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

const withUnwrappedBody = <Spec extends { readonly body: string }>(spec: Spec): Spec => ({
  ...spec,
  body: unwrapped(spec.body),
});

const withUnwrappedBodies = (spec: PullRequestSpec): PullRequestSpec => ({
  ...withUnwrappedBody(spec),
  issue: withUnwrappedBody(spec.issue),
});

/**
 * Defines the presenter's pull request the teammate leaves review comments on.
 */
export const ReviewedPullRequest = withUnwrappedBodies(ExtractStockLevel);

/**
 * Defines the teammate's pull request `peer-respond` fixes and answers on.
 */
export const RespondingPullRequest = withUnwrappedBodies(ExpiryWindow);

export const PullRequests: readonly PullRequestSpec[] = [
  withUnwrappedBodies(MoneyMinorUnits),
  RespondingPullRequest,
  withUnwrappedBodies(MoneyFormatParts),
  ReviewedPullRequest,
  withUnwrappedBodies(ApiStockLevel),
];

export const Issues: readonly IssueSpec[] = [
  ...StandaloneIssues.map(withUnwrappedBody),
  ...PullRequests.map(({ issue }) => issue),
];

export const ReviewComments: readonly ReviewCommentSpec[] =
  WrappedReviewComments.map(withUnwrappedBody);

export const PreparedReplies: readonly PreparedReply[] = WrappedReplies.map(withUnwrappedBody);
