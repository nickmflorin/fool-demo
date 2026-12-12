/**
 * Describes an issue on the simulated board.
 */
interface BoardIssue {
  author: 'peer' | 'presenter';
  key: string;
  labels: readonly string[];
  title: string;
}

/**
 * Describes a pull request open on the simulated board when a run starts.
 */
interface BoardPullRequest {
  author: 'peer' | 'presenter';
  branch: string;
  /**
   * The key of the issue the pull request closes, which is its own key as well.
   */
  key: string;
  /**
   * The key of the pull request this one is stacked on, or null where its base is `main`.
   */
  stackedOn: null | string;
  title: string;
}

/**
 * Defines the issues a run starts with, numbered from 1 in this order.
 */
export const BoardIssues = [
  {
    author: 'presenter',
    key: 'low-stock-boundary',
    labels: ['bug', 'ready'],
    title: 'An item exactly at its threshold is not flagged for reorder',
  },
  {
    author: 'presenter',
    key: 'reorder-case-size',
    labels: ['feature', 'ready'],
    title: 'Round the reorder quantity up to the case size',
  },
  {
    author: 'presenter',
    key: 'shopping-list-endpoint',
    labels: ['feature', 'ready'],
    title: 'Add a shopping list endpoint to the API',
  },
  {
    author: 'presenter',
    key: 'grams-to-ounces',
    labels: ['feature', 'ready'],
    title: 'Convert grams to ounces',
  },
  {
    author: 'presenter',
    key: 'multi-household',
    labels: ['feature', 'needs-design'],
    title: 'Support several households in one pantry',
  },
  {
    author: 'peer',
    key: 'money-minor-units',
    labels: ['feature'],
    title: 'Format amounts under one major unit in minor units',
  },
  {
    author: 'peer',
    key: 'expiry-window',
    labels: ['feature'],
    title: 'List the items that expire within a number of days',
  },
  {
    author: 'peer',
    key: 'money-format-parts',
    labels: ['feature'],
    title: 'Expose formatted money as its parts',
  },
  {
    author: 'presenter',
    key: 'extract-stock-level',
    labels: ['feature'],
    title: "Extract an item's stock level into the pantry package",
  },
  {
    author: 'presenter',
    key: 'api-stock-level',
    labels: ['feature'],
    title: 'Report the stock status from the API',
  },
] as const satisfies readonly BoardIssue[];

/**
 * Defines the pull requests open when a run starts, numbered after the issues in this order.
 */
export const BoardPullRequests = [
  {
    author: 'peer',
    branch: 'feat/money-minor-units',
    key: 'money-minor-units',
    stackedOn: null,
    title: 'feat(units): format small amounts in minor units',
  },
  {
    author: 'peer',
    branch: 'feat/expiry-window',
    key: 'expiry-window',
    stackedOn: null,
    title: 'feat(pantry): add an expiry window',
  },
  {
    author: 'peer',
    branch: 'feat/money-format-parts',
    key: 'money-format-parts',
    stackedOn: null,
    title: 'feat(units): return formatted money as parts',
  },
  {
    author: 'presenter',
    branch: 'feat/extract-stock-level',
    key: 'extract-stock-level',
    stackedOn: null,
    title: 'feat(pantry): extract stock level',
  },
  {
    author: 'presenter',
    branch: 'feat/api-stock-level',
    key: 'api-stock-level',
    stackedOn: 'extract-stock-level',
    title: 'feat(api): use stock level in the API',
  },
] as const satisfies readonly BoardPullRequest[];
