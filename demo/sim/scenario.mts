import type { Developer, DeveloperId, WorldOptions } from './types.mts';
import type { Severity } from '../mission-control/src/events.ts';

import { Issues } from '../scenario/content.mts';

import { BoardIssues, BoardPullRequests } from './board.mts';

export const Nick: DeveloperId = 'nickmflorin';
export const Teammate: DeveloperId = 'nicksfriend-ai';
export const Maya: DeveloperId = 'maya';
export const Jonas: DeveloperId = 'jonas';

/**
 * Describes a CI failure a write carries that no local check sees.
 */
export interface Planted {
  /**
   * What the agent fixing CI finds the failure comes from.
   */
  cause: string;
  defect: string;
  expected: string;
  file: string;
  /**
   * The fix the agent applies, as the fix event names it.
   */
  fix: string;
  line: number;
  message: string;
  name: string;
  received: string;
  /**
   * The assertion's own words, as the failing test names what it checks.
   */
  rule: string;
  spec: string;
}

/**
 * Describes what implementing an issue writes.
 */
export interface WorkSpec {
  /**
   * What the agent says it is doing as it starts writing.
   */
  build: string;
  files: string[];
  planted?: Planted;
  /**
   * A defect a rebase brings in when it resolves a conflict in the defect's file: the resolution
   * keeps this pull request's side and drops what main added there.
   */
  rebaseDefect?: Planted;
  slug: string;
  /**
   * The pull request's title, which says what changed.
   */
  title: string;
  topics: string[];
}

export interface IssueSeed {
  assignee: DeveloperId | null;
  author: DeveloperId;
  key: null | string;
  labels: string[];
  number: number;
  short: string;
  title: string;
  work: null | WorkSpec;
}

export interface CommentSeed {
  body: string;
  file: string;
  line: number;
  /**
   * The reply the author gives, and whether it fixes the comment or declines it.
   */
  reply: null | { body: string; outcome: 'declined' | 'fixed' };
  severity: Severity;
  /**
   * A few words naming the finding, for a refuter and the findings list.
   */
  title: string;
}

/**
 * Describes a review a scenario plans for a pull request: who raises what, and the verdict.
 */
export interface ReviewPlan {
  comments: CommentSeed[];
  summary: string;
  verdict: 'APPROVE' | 'COMMENT' | 'REQUEST_CHANGES';
}

export interface PrSeed {
  author: DeveloperId;
  branch: string;
  files: string[];
  /**
   * The first review another developer gives it, where the scenario plans one.
   */
  firstReview: null | ReviewPlan;
  issue: number;
  number: number;
  /**
   * The review already on the pull request when the run starts.
   */
  seededReview: null | { by: DeveloperId; plan: ReviewPlan };
  short: string;
  stackedOn: null | number;
  title: string;
}

export interface ScenarioSeed {
  /**
   * The issues each developer's backlog work takes, in order.
   */
  backlog: Record<DeveloperId, number[]>;
  developers: Developer[];
  issues: IssueSeed[];
  name: string;
  prs: PrSeed[];
}

const Work: Record<string, WorkSpec> = {
  'api-stock-level': {
    build: 'Serializing the stock status beside the stock',
    files: [
      'services/api/src/serialize.mts',
      'services/api/tests/serialize.test.mts',
      'services/api/tests/handlers.test.mts',
    ],
    slug: 'api-stock-level',
    title: 'feat(api): report the stock status',
    topics: ['Architecture', 'TypeScript', 'Testing'],
  },
  'expiry-window': {
    build: 'Checking an expiry date against a window of days',
    files: [
      'packages/pantry/src/expiry.mts',
      'packages/pantry/src/pantry.mts',
      'packages/pantry/tests/expiry.test.mts',
    ],
    planted: {
      cause: 'The window stops before its last day, which the issue says counts',
      defect: 'expiry-window-last-day',
      expected: 'true',
      file: 'packages/pantry/src/expiry.mts',
      fix: 'Include the last day of the window',
      line: 14,
      message: 'leaves out the last day of the window',
      name: 'expiresWithin > includes the last day of the window',
      received: 'false',
      rule: 'includes the last day of the window',
      spec: 'packages/pantry/tests/expiry.test.mts',
    },
    slug: 'expiry-window',
    title: 'feat(pantry): add an expiry window',
    topics: ['TypeScript', 'Error Handling', 'Testing'],
  },
  'extract-stock-level': {
    build: 'Naming an item out, low or fine in one function',
    files: [
      'packages/pantry/src/stock-level.mts',
      'packages/pantry/src/index.mts',
      'packages/pantry/tests/stock-level.test.mts',
    ],
    slug: 'extract-stock-level',
    title: 'feat(pantry): extract stock level',
    topics: ['Code Organization', 'TypeScript', 'Testing'],
  },
  'grams-to-ounces': {
    build: 'Adding ounces to the mass dimension, with specs to six places',
    files: ['packages/units/src/quantity.mts', 'packages/units/tests/quantity.test.mts'],
    slug: 'grams-to-ounces',
    title: 'feat(units): convert between grams and ounces',
    topics: ['TypeScript', 'Testing', 'Style'],
  },
  'low-stock-boundary': {
    build: 'Rounding the converted threshold once, and pinning the boundary',
    files: [
      'packages/pantry/src/reorder.mts',
      'packages/pantry/tests/reorder.test.mts',
      'services/api/tests/server.test.mts',
    ],
    slug: 'low-stock-boundary',
    title: 'fix(pantry): flag an item exactly at its threshold for reorder',
    topics: ['TypeScript', 'Testing', 'Error Handling'],
  },
  'money-format-parts': {
    build: 'Returning the text, the symbol and the number from one formatter',
    files: [
      'packages/units/src/money.mts',
      'services/api/src/serialize.mts',
      'clis/larder/src/commands/list.mts',
      'packages/units/tests/money.test.mts',
    ],
    slug: 'money-format-parts',
    title: 'feat(units): return formatted money as parts',
    topics: ['TypeScript', 'Architecture', 'Testing'],
  },
  'money-minor-units': {
    build: 'Formatting an amount under one major unit in the minor unit',
    files: ['packages/units/src/money.mts', 'packages/units/tests/money.test.mts'],
    slug: 'money-minor-units',
    title: 'feat(units): format small amounts in minor units',
    topics: ['TypeScript', 'Testing', 'Style'],
  },
  'reorder-case-size': {
    build: 'Rounding the shortfall up to whole cases, a spec per table row',
    files: ['packages/pantry/src/reorder.mts', 'packages/pantry/tests/reorder.test.mts'],
    planted: {
      cause: 'A part case is rounded down, so the shortfall is never covered',
      defect: 'case-size-round-down',
      expected: '2',
      file: 'packages/pantry/src/reorder.mts',
      fix: 'Round a part case up to a whole one',
      line: 22,
      message: 'rounds a part case down',
      name: 'reorder > rounds a part case up to a whole one',
      received: '1',
      rule: 'rounds a part case up',
      spec: 'packages/pantry/tests/reorder.test.mts',
    },
    slug: 'reorder-case-size',
    title: 'feat(pantry): round the reorder quantity up to whole cases',
    topics: ['TypeScript', 'Testing', 'Code Organization'],
  },
  'shopping-list-endpoint': {
    build: 'Writing GET /shopping-list and summing the line totals',
    files: [
      'services/api/src/handlers.mts',
      'services/api/src/server.mts',
      'packages/units/src/money.mts',
      'services/api/tests/handlers.test.mts',
    ],
    planted: {
      cause: 'The line totals are rounded before they are summed',
      defect: 'rounding-off-by-one',
      expected: '"$4.50"',
      file: 'packages/units/src/money.mts',
      fix: 'Sum the lines first, round once',
      line: 14,
      message: 'rounds each line before summing',
      name: 'shopping list > totals the lines, then rounds once',
      received: '"$4.51"',
      rule: 'rounds a partial unit up',
      spec: 'services/api/tests/handlers.test.mts',
    },
    rebaseDefect: {
      cause: "The rebase kept this branch's formatMoney and dropped the sign handling main added",
      defect: 'rebase-dropped-sign',
      expected: '"-$1.20"',
      file: 'packages/units/src/money.mts',
      fix: "Restore main's sign handling in formatMoney",
      line: 9,
      message: 'puts the minus sign after the currency symbol',
      name: 'money > formats a negative amount with a leading minus',
      received: '"$-1.20"',
      rule: 'formats a negative amount',
      spec: 'packages/units/tests/money.test.mts',
    },
    slug: 'shopping-list',
    title: 'feat(api): add a shopping list endpoint',
    topics: ['TypeScript', 'Error Handling', 'Testing', 'Architecture'],
  },
};

/**
 * Defines what implementing an issue of a conversation writes, where the issue the live demo seeds
 * asks for less than the one of the same key on the simulated board.
 */
const ConversationWork: Record<string, WorkSpec> = {
  ...Work,
  'expiry-window': {
    ...Work['expiry-window'],
    build: 'Listing the items that expire inside a window of days',
  },
  'grams-to-ounces': {
    build: 'Adding ounces to the mass units, and accepting them on a restock',
    files: [
      'packages/units/src/quantity.mts',
      'services/api/src/handlers.mts',
      'packages/units/tests/quantity.test.mts',
    ],
    slug: 'grams-to-ounces',
    title: 'feat(units): convert between grams and ounces',
    topics: ['TypeScript', 'Testing', 'Style'],
  },
  'low-stock-boundary': {
    ...Work['low-stock-boundary'],
    build: 'Counting an item exactly at its threshold, and pinning the boundary',
    files: [
      'packages/pantry/src/reorder.mts',
      'packages/pantry/tests/reorder.test.mts',
      'packages/pantry/tests/pantry.test.mts',
    ],
  },
  'money-format-parts': {
    build: 'Splitting a formatted amount into its symbol and its number',
    files: [
      'packages/units/src/money.mts',
      'packages/units/src/index.mts',
      'packages/units/tests/money.test.mts',
    ],
    slug: 'money-format-parts',
    title: 'feat(units): give the parts of formatted money',
    topics: ['TypeScript', 'Architecture', 'Testing'],
  },
  'reorder-case-size': {
    ...Work['reorder-case-size'],
    build: 'Rounding the shortfall up to whole cases',
  },
  'shopping-list-endpoint': {
    build: 'Writing GET /shopping-list from the items running low',
    files: [
      'services/api/src/handlers.mts',
      'services/api/src/server.mts',
      'services/api/tests/handlers.test.mts',
      'services/api/tests/server.test.mts',
    ],
    planted: {
      cause: 'The list is built from every item, and not only from those running low',
      defect: 'shopping-list-every-item',
      expected: '[]',
      file: 'services/api/src/handlers.mts',
      fix: 'List only the items that need reordering',
      line: 88,
      message: 'lists an item that needs no order',
      name: 'shopping list > is empty where nothing needs ordering',
      received: '[{ "name": "Rice", "quantity": 0 }]',
      rule: 'is empty where nothing needs ordering',
      spec: 'services/api/tests/handlers.test.mts',
    },
    slug: 'shopping-list',
    title: 'feat(api): add a shopping list endpoint',
    topics: ['TypeScript', 'Error Handling', 'Testing', 'Architecture'],
  },
};

const TeamIssues: IssueSeed[] = [
  {
    assignee: Maya,
    author: Maya,
    key: null,
    labels: ['feature', 'ready'],
    number: 16,
    short: 'Sort low stock by shortfall',
    title: 'Sort the low-stock list by how far each item is below its threshold',
    work: {
      build: 'Sorting by the shortfall, ties broken by name',
      files: ['packages/pantry/src/pantry.mts', 'packages/pantry/tests/pantry.test.mts'],
      slug: 'low-stock-order',
      title: 'feat(pantry): sort the low-stock list by shortfall',
      topics: ['TypeScript', 'Testing'],
    },
  },
  {
    assignee: Jonas,
    author: Jonas,
    key: null,
    labels: ['bug', 'ready'],
    number: 17,
    short: 'Reject a negative restock',
    title: 'Reject a negative restock amount in the API',
    work: {
      build: 'Validating the restock body and answering 400',
      files: ['services/api/src/handlers.mts', 'services/api/tests/handlers.test.mts'],
      slug: 'negative-restock',
      title: 'fix(api): reject a negative restock amount',
      topics: ['Error Handling', 'Architecture', 'Testing'],
    },
  },
  {
    assignee: Maya,
    author: Maya,
    key: null,
    labels: ['feature', 'ready'],
    number: 18,
    short: 'Teaspoons and tablespoons',
    title: 'Add teaspoons and tablespoons to the volume units',
    work: {
      build: 'Adding tsp and tbsp beside millilitres',
      files: ['packages/units/src/quantity.mts', 'packages/units/tests/quantity.test.mts'],
      slug: 'spoon-units',
      title: 'feat(units): add teaspoons and tablespoons',
      topics: ['TypeScript', 'Testing', 'Style'],
    },
  },
  {
    assignee: Jonas,
    author: Jonas,
    key: null,
    labels: ['feature', 'ready'],
    number: 19,
    short: 'Expiry in the list command',
    title: 'Show expiry dates in the larder list command',
    work: {
      build: 'Adding an expiry column to `larder list`',
      files: ['clis/larder/src/commands/list.mts', 'clis/larder/tests/commands/list.test.mts'],
      slug: 'list-expiry',
      title: 'feat(cli): show expiry dates in the list command',
      topics: ['TypeScript', 'Code Organization', 'Testing'],
    },
  },
];

const Short: Record<string, string> = {
  'api-stock-level': 'Stock level in the API',
  'expiry-window': 'Expiry window',
  'extract-stock-level': 'Extract stock level',
  'grams-to-ounces': 'Grams to ounces',
  'low-stock-boundary': 'Low-stock boundary',
  'money-format-parts': 'Money as parts',
  'money-minor-units': 'Money in minor units',
  'multi-household': 'Several households',
  'reorder-case-size': 'Round up to case size',
  'shopping-list-endpoint': 'Shopping list',
};

const PrFiles: Record<string, string[]> = {
  'api-stock-level': ['services/api/src/serialize.mts', 'services/api/tests/serialize.test.mts'],
  'expiry-window': [
    'packages/pantry/src/expiry.mts',
    'packages/pantry/src/pantry.mts',
    'packages/pantry/tests/expiry.test.mts',
  ],
  'extract-stock-level': ['packages/pantry/src/stock-level.mts', 'packages/pantry/src/index.mts'],
  'money-format-parts': [
    'packages/units/src/money.mts',
    'services/api/src/serialize.mts',
    'clis/larder/src/commands/list.mts',
  ],
  'money-minor-units': ['packages/units/src/money.mts', 'packages/units/tests/money.test.mts'],
};

const FirstReviews: Record<string, ReviewPlan> = {
  'expiry-window': {
    comments: [
      {
        body:
          'The window is built by casting the parsed date `as unknown as number`. ' +
          'A parse with no cast lets the compiler check the arithmetic.',
        file: 'packages/pantry/src/expiry.mts',
        line: 9,
        reply: {
          body:
            'Good catch. The date arithmetic goes through `Date.parse` now, so nothing is cast ' +
            'and the compiler checks every step. Fixed in the commit I just pushed.',
          outcome: 'fixed',
        },
        severity: 'medium',
        title: 'date cast as unknown as number',
      },
      {
        body:
          'This spec is skipped with `it.skip`, ' +
          'so the last day of the window is never checked.',
        file: 'packages/pantry/tests/expiry.test.mts',
        line: 31,
        reply: {
          body:
            'You are right, I skipped it when it failed and meant to come back. It is back on ' +
            'and passing now, in the commit I just pushed.',
          outcome: 'fixed',
        },
        severity: 'medium',
        title: 'spec for the last day is skipped',
      },
      {
        body:
          'Off by one: `<` leaves the last day of the window out, ' +
          'and the issue says it counts.',
        file: 'packages/pantry/src/expiry.mts',
        line: 14,
        reply: {
          body:
            'Yes, that was an off-by-one: the last day of the window was left out. The ' +
            'comparison includes it now, and the spec for that day runs. Fixed in the commit ' +
            'I just pushed.',
          outcome: 'fixed',
        },
        severity: 'high',
        title: 'last day of the window left out',
      },
    ],
    summary: 'The last day of the window is left out, and the spec that would catch it is skipped.',
    verdict: 'REQUEST_CHANGES',
  },
  'money-format-parts': {
    comments: [
      {
        body:
          '`amount` is the unsigned number, so a caller that wants the sign ' +
          'has to read it from `text`. Worth a line in the reference page.',
        file: 'packages/units/src/money.mts',
        line: 22,
        reply: {
          body: 'Added a line on the sign to the reference page in the commit I just pushed.',
          outcome: 'fixed',
        },
        severity: 'low',
        title: 'amount drops the sign',
      },
    ],
    summary: 'Clean change; every caller moves with it. One note on the sign.',
    verdict: 'APPROVE',
  },
  'money-minor-units': {
    comments: [
      {
        body:
          '`formatMinor` keeps its own table of currency symbols beside the one `format` uses. ' +
          'One table would keep them from drifting.',
        file: 'packages/units/src/money.mts',
        line: 31,
        reply: {
          body:
            'Fair, but the minor-unit symbols are a different set (¢, p, c), so I would rather ' +
            'keep them apart. Leaving this as is.',
          outcome: 'declined',
        },
        severity: 'low',
        title: 'second currency symbol table',
      },
    ],
    summary: 'Works for all three currencies and the boundary. One note on the symbol table.',
    verdict: 'APPROVE',
  },
};

const seededReviewOf = (key: string): PrSeed['seededReview'] => {
  if (key !== 'extract-stock-level') {
    return null;
  }
  return {
    by: Teammate,
    plan: {
      comments: [
        {
          body:
            'Could we export `StockStatus` here as well? The API will want to type its new ' +
            "field, and without the export it has to reach for `StockLevel['status']`, which " +
            'reads worse and hides the name we gave the union.',
          file: 'packages/pantry/src/index.mts',
          line: 4,
          reply: {
            body: 'Exported `StockStatus` beside `StockLevel`, so the API can name the union.',
            outcome: 'fixed',
          },
          severity: 'low',
          title: 'export StockStatus too',
        },
        {
          body:
            'I think this branch is dead code. `quantity()` rejects an amount of zero, so ' +
            "`item.stock.amount` can never be `0` here and `'out'` is unreachable. Can we " +
            "drop the `'out'` status and this check, and keep the union to `'low' | 'ok'`?",
          file: 'packages/pantry/src/stock-level.mts',
          line: 12,
          reply: {
            body:
              '`quantity()` rejects zero for a mass or a volume, but a count of 0 is ' +
              "allowed and is exactly the empty shelf, so 'out' is reachable. " +
              'Added a spec for it rather than dropping the branch.',
            outcome: 'declined',
          },
          severity: 'medium',
          title: "'out' branch looks unreachable",
        },
      ],
      summary: 'Two things from a first pass. Happy to look again once CI is green.',
      verdict: 'COMMENT',
    },
  };
};

const developersOf = (scenario: WorldOptions['scenario']): Developer[] => {
  const pair: Developer[] = [
    { id: Nick, name: 'Nick', works: 'agents' },
    { id: Teammate, name: 'Teammate', works: 'hand' },
  ];
  switch (scenario) {
    case 'conversation':
      return pair.map(developer => ({ ...developer, works: 'agents' }));
    case 'single':
      return pair;
    case 'team':
      return [
        ...pair,
        { id: Maya, name: 'Maya', works: 'agents' },
        { id: Jonas, name: 'Jonas', works: 'agents' },
      ];
  }
};

const AuthorOf: Record<'peer' | 'presenter', DeveloperId> = { peer: Teammate, presenter: Nick };

/**
 * Builds the seed of a scenario from the simulated board: issues 1 to 10, then the pull requests
 * from 11, then the team's own issues. Issue 2 is in no backlog, so a presenter in manual mode has
 * a ready issue to hand an agent. A conversation takes the issues the live demo seeds, in that
 * order, with both developers working through agents and no pull request open.
 */
export const seedOf = (scenario: WorldOptions['scenario']): ScenarioSeed => {
  const issues: IssueSeed[] = BoardIssues.map((issue, index) => ({
    assignee: null,
    author: AuthorOf[issue.author],
    key: issue.key,
    labels: [...issue.labels],
    number: index + 1,
    short: Short[issue.key] ?? issue.title,
    title: issue.title,
    work: Work[issue.key] ?? null,
  }));

  const issueNumberOf = (key: string): number =>
    BoardIssues.findIndex(issue => issue.key === key) + 1;

  const prNumberOf = (key: string): number =>
    BoardIssues.length + BoardPullRequests.findIndex(spec => spec.key === key) + 1;

  const prs: PrSeed[] = BoardPullRequests.map(spec => ({
    author: AuthorOf[spec.author],
    branch: spec.branch,
    files: PrFiles[spec.key] ?? [],
    firstReview: FirstReviews[spec.key] ?? null,
    issue: issueNumberOf(spec.key),
    number: prNumberOf(spec.key),
    seededReview: seededReviewOf(spec.key),
    short: Short[spec.key] ?? spec.title,
    stackedOn: spec.stackedOn === null ? null : prNumberOf(spec.stackedOn),
    title: spec.title,
  }));
  switch (scenario) {
    case 'conversation':
      return {
        backlog: {},
        developers: developersOf(scenario),
        issues: Issues.map((issue, index) => ({
          assignee: issue.assignee === null ? null : AuthorOf[issue.assignee],
          author: AuthorOf[issue.author],
          key: issue.key,
          labels: [...issue.labels],
          number: index + 1,
          short: Short[issue.key] ?? issue.title,
          title: issue.title,
          work: ConversationWork[issue.key] ?? null,
        })),
        name: 'larder',
        prs: [],
      };
    case 'single':
      return {
        backlog: { [Nick]: [1, 3, 4] },
        developers: developersOf(scenario),
        issues,
        name: 'larder',
        prs,
      };
    case 'team':
      return {
        backlog: { [Jonas]: [17, 19], [Maya]: [16, 18], [Nick]: [1, 4, 3] },
        developers: developersOf(scenario),
        issues: [...issues, ...TeamIssues],
        name: 'larder-team',
        prs,
      };
  }
};

/**
 * Defines a few lines of plausible code per file, for a review comment's excerpt.
 */
export const CodeOf: Record<string, string[]> = {
  'packages/pantry/src/expiry.mts': [
    'export const expiresWithin = (item: Item, today: string, days: number): boolean => {',
    '  const start = Date.parse(today) as unknown as number;',
    '  return item.expires !== undefined && dayOf(item.expires) < start + days * DayMs;',
  ],
  'packages/pantry/src/reorder.mts': [
    'export const needsReorder = (item: Item): boolean =>',
    '  compare(item.stock, item.threshold) <= 0;',
    '',
  ],
  'packages/units/src/money.mts': [
    'export const totalOf = (lines: readonly Money[]): Money =>',
    '  lines.reduce((sum, line) =>',
    '    add(sum, round(line)), zero(lines[0]?.currency));',
  ],
  'services/api/src/handlers.mts': [
    'export const shoppingList: Handler = ({ pantry }) => {',
    '  const lines = pantry.lowStock().map(toShoppingLine);',
    '  return { body: lines, status: 200 };',
  ],
};

export const codeAround = (file: string, line: number): string[] => {
  const code = CodeOf[file] ?? [
    'export const resultOf = (input: Input): Result => {',
    '  const value = parse(input);',
    '  return value === undefined ? miss(input) : hit(value);',
  ];
  return code.map((text, index) => `${String(line - 1 + index).padStart(3)} │ ${text}`);
};
