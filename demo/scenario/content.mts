export type Author = 'peer' | 'presenter';

export interface LabelSpec {
  readonly color: string;
  readonly description: string;
  readonly name: string;
}

export interface IssueSpec {
  /**
   * Whose work the issue is, and nobody's where it is not ready to build.
   */
  readonly assignee: Author | null;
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
  assignee: 'presenter',
  author: 'presenter',
  body: `The pantry package says whether an item is out of stock, running low or fine.

## Done when

- An item with no stock is \`out\`.
- An item that has stock and needs reordering is \`low\`, and any other item is \`ok\`.
- Other packages can use it.`,
  key: 'extract-stock-level',
  labels: ['feature', 'ready'],
  title: "Extract an item's stock level into the pantry package",
};

const AllIssues: readonly IssueSpec[] = [
  {
    assignee: 'presenter',
    author: 'presenter',
    body: `An item whose stock is exactly at its threshold needs reordering. Today it is
missing from the low-stock list.

## Done when

- With \`25 g\` in stock and a threshold of \`25 g\`, an item needs reordering.
- Nothing changes for an item above or below its threshold.`,
    key: 'low-stock-boundary',
    labels: ['bug', 'ready'],
    title: 'An item exactly at its threshold is not flagged for reorder',
  },
  {
    assignee: 'presenter',
    author: 'presenter',
    body: `The suggested order is a whole number of cases, because suppliers only sell by the case.

## Done when

- A shortfall of \`7\` with a case size of \`12\` gives an order of \`12\`.
- A shortfall of \`24\` with a case size of \`12\` stays \`24\`.
- An item that does not need reordering still has an order of \`0\`.`,
    key: 'reorder-case-size',
    labels: ['feature', 'ready'],
    title: 'Round the reorder quantity up to the case size',
  },
  {
    assignee: 'presenter',
    author: 'presenter',
    body: `\`GET /shopping-list\` answers with what to buy.

## Done when

- It answers \`200\` with one \`{ "name", "quantity" }\` for each item that needs reordering,
  where \`quantity\` is its suggested order.
- A pantry with nothing to order answers with an empty list.`,
    key: 'shopping-list-endpoint',
    labels: ['feature', 'ready'],
    title: 'Add a shopping list endpoint to the API',
  },
  {
    assignee: 'peer',
    author: 'peer',
    body: `An amount can be given in ounces, written \`oz\`. One ounce is \`28.349523125\` grams.

## Done when

- \`16 oz\` converts to \`453.59237 g\`.
- The API accepts \`oz\` as the unit when an item is restocked.`,
    key: 'grams-to-ounces',
    labels: ['feature', 'ready'],
    title: 'Convert grams to ounces',
  },
  {
    assignee: null,
    author: 'presenter',
    body: `People who share a flat want a pantry each, with their own stock and shopping list.

## Done when

- A short design says how a request names its household, and whether two households can share an
  item.
- Nothing is built under this issue.`,
    key: 'multi-household',
    labels: ['feature', 'needs-design'],
    title: 'Support several households in one pantry',
  },
  {
    assignee: 'peer',
    author: 'peer',
    body: `Money under one major unit shows in the minor unit, so forty-five cents reads
\`45¢\` and not \`$0.45\`.

## Done when

- \`45\` US cents show as \`45¢\`, \`99\` pence as \`99p\` and \`45\` euro cents as \`45c\`.
- Zero still shows as \`$0.00\`, and \`$1.00\` and above look as they do today.`,
    key: 'money-minor-units',
    labels: ['feature', 'ready'],
    title: 'Format amounts under one major unit in minor units',
  },
  {
    assignee: 'peer',
    author: 'peer',
    body: `The pantry lists the items that expire within a number of days from a given day.

## Done when

- From \`2026-03-01\` and for \`7\` days, an item that expires on \`2026-03-01\` or on
  \`2026-03-08\` is listed, and one that expires on \`2026-03-09\` is not.
- An item with no expiry date is never listed.`,
    key: 'expiry-window',
    labels: ['feature', 'ready'],
    title: 'List the items that expire within a number of days',
  },
  {
    assignee: 'peer',
    author: 'peer',
    body: `A client can get the currency symbol and the number of an amount of money
separately, to line prices up in a column.

## Done when

- \`$12.50\` gives the symbol \`$\` and the number \`12.50\`.
- Other packages can use it.
- Nothing that shows money today changes.`,
    key: 'money-format-parts',
    labels: ['feature', 'ready'],
    title: 'Expose formatted money as its parts',
  },
  ExtractStockLevel,
  {
    assignee: 'presenter',
    author: 'presenter',
    body: `Every item the API returns also has a \`stockStatus\` of \`ok\`, \`low\` or \`out\`.

## Done when

- The status is the pantry package's own answer.
- Every other field keeps its name and its value.`,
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
