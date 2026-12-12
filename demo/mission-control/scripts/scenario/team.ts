import type { Drama } from './log.ts';
import type { Severity } from '../../src/events.ts';

import { createLog, Rules } from './log.ts';

const Maya = 'maya';
const Jonas = 'jonas';
const Priya = 'priya';
const Theo = 'theo';
const Session = 'fleet-larder';

const Name: Record<string, string> = {
  [Jonas]: 'Jonas',
  [Maya]: 'Maya',
  [Priya]: 'Priya',
  [Theo]: 'Theo',
};

interface Change {
  branch: string;
  build: string;
  buildDrama: Drama[];
  dev: string;
  file: string;
  files: string[];
  finding: string;
  findings: [Severity, string][];
  fix: string;
  fixDrama: Drama[];
  insight: string;
  issue: number;
  issueTitle: string;
  mergeAt: number;
  number: number;
  probe: string;
  read: string;
  reviewer: string;
  title: string;
}

const Changes: Change[] = [
  {
    branch: 'low-stock-threshold',
    build: 'Writing the fix, and a spec at exactly the threshold',
    buildDrama: ['tests'],
    dev: Maya,
    file: 'packages/pantry/src/stock-level.mts',
    files: ['packages/pantry/src/stock-level.mts', 'packages/pantry/tests/stock-level.test.mts'],
    finding: 'The boundary is fixed, but zero stock has no test',
    findings: [['low', 'no case for zero stock']],
    fix: 'Adding the missing case for zero stock',
    fixDrama: [],
    insight: 'Found it: the check uses > where it needs >=',
    issue: 1,
    issueTitle: 'An item exactly at its threshold is not flagged for reorder',
    mergeAt: 43.8,
    number: 25,
    probe: 'Trying the alert just below, at, and above the line',
    read: 'The task: the low-stock alert misses the boundary',
    reviewer: Priya,
    title: 'Low-stock threshold',
  },
  {
    branch: 'round-to-case-size',
    build: 'Writing the round-up, with specs for odd case sizes',
    buildDrama: ['lint'],
    dev: Maya,
    file: 'packages/pantry/src/reorder.mts',
    files: ['packages/pantry/src/reorder.mts', 'packages/pantry/tests/reorder.test.mts'],
    finding: 'A case size of 0 would divide by zero',
    findings: [['medium', 'case size of 0 divides by zero']],
    fix: 'Guarding against a case size of zero',
    fixDrama: ['tests'],
    insight: 'The reorder maths all lives in one function',
    issue: 2,
    issueTitle: 'Round the reorder quantity up to the case size',
    mergeAt: 45.3,
    number: 26,
    probe: 'Feeding the round-up a case size of zero',
    read: 'Reading the task: round reorders up to a full case',
    reviewer: Theo,
    title: 'Round up to case size',
  },
  {
    branch: 'shopping-list-endpoint',
    build: 'Writing the handler, the serializer and their specs',
    buildDrama: ['types'],
    dev: Jonas,
    file: 'services/api/src/handlers.mts',
    files: [
      'services/api/src/handlers.mts',
      'services/api/src/serialize.mts',
      'packages/pantry/src/reorder.mts',
    ],
    finding: 'An empty pantry makes it answer with an error',
    findings: [
      ['medium', 'endpoint returns 500 for an empty pantry'],
      ['low', 'list order is unstable'],
    ],
    fix: 'Returning an empty list instead of an error',
    fixDrama: ['lint'],
    insight: 'The list is everything below its reorder level',
    issue: 3,
    issueTitle: 'Add a shopping list endpoint to the API',
    mergeAt: 47.0,
    number: 27,
    probe: 'Asking the new endpoint about an empty pantry',
    read: 'Reading the task: a shopping list for the pantry',
    reviewer: Maya,
    title: 'Add a shopping list endpoint to the API',
  },
  {
    branch: 'grams-to-ounces',
    build: 'Writing toOunces, and a spec for the rounding',
    buildDrama: [],
    dev: Jonas,
    file: 'packages/units/src/quantity.mts',
    files: [
      'packages/units/src/quantity.mts',
      'packages/units/tests/quantity.test.mts',
      'clis/larder/src/commands/list.mts',
    ],
    finding: 'Rounding to two places loses a sliver of an ounce',
    findings: [['low', 'rounding to two places drops 0.005 oz']],
    fix: 'Keeping one more decimal place fixes the rounding',
    fixDrama: [],
    insight: 'There is already a quantity type to build this on',
    issue: 4,
    issueTitle: 'Convert grams to ounces',
    mergeAt: 40.6,
    number: 28,
    probe: 'Converting a few awkward weights by hand to compare',
    read: 'Reading the task: convert grams to ounces',
    reviewer: Priya,
    title: 'Grams to ounces',
  },
  {
    branch: 'pantry-search',
    build: 'Writing the search, and specs for partial names',
    buildDrama: ['lint', 'tests'],
    dev: Priya,
    file: 'packages/pantry/src/search.mts',
    files: ['packages/pantry/src/search.mts', 'packages/pantry/tests/search.test.mts'],
    finding: 'A name with an accent never matches',
    findings: [['medium', 'accented names never match']],
    fix: 'Folding accents before comparing names',
    fixDrama: [],
    insight: 'Names need matching without caring about capitals',
    issue: 5,
    issueTitle: 'Search the pantry by name',
    mergeAt: 44.6,
    number: 29,
    probe: 'Searching for "creme" when the item is "Crème"',
    read: 'Reading the task: find pantry items by name',
    reviewer: Jonas,
    title: 'Pantry search',
  },
  {
    branch: 'restock-dry-run',
    build: 'Writing the dry run on top of the reorder function',
    buildDrama: ['format'],
    dev: Priya,
    file: 'packages/pantry/src/reorder.mts',
    files: ['clis/larder/src/commands/restock.mts', 'packages/pantry/src/reorder.mts'],
    finding: 'The preview and the real order can differ by one case',
    findings: [['medium', 'preview and order disagree by one case']],
    fix: 'Making the preview call the same code as the order',
    fixDrama: ['tests'],
    insight: 'The preview needs the same maths as the real order',
    issue: 6,
    issueTitle: 'Restock command dry run',
    mergeAt: 49.6,
    number: 30,
    probe: 'Checking that the dry run really orders nothing',
    read: 'Reading the task: preview a restock without ordering',
    reviewer: Theo,
    title: 'Restock dry run',
  },
  {
    branch: 'expiry-digest',
    build: 'Writing the digest, grouped by the day things expire',
    buildDrama: ['spelling', 'lint'],
    dev: Theo,
    file: 'packages/pantry/src/digest.mts',
    files: [
      'packages/pantry/src/digest.mts',
      'packages/pantry/src/expiry.mts',
      'packages/pantry/tests/digest.test.mts',
    ],
    finding: 'An empty week still sends an empty email',
    findings: [
      ['medium', 'an empty week still sends an email'],
      ['low', 'days are not sorted'],
    ],
    fix: 'Sending nothing when nothing is about to expire',
    fixDrama: [],
    insight: 'Items with no expiry date have to be left out',
    issue: 7,
    issueTitle: 'Weekly expiry digest',
    mergeAt: 46.2,
    number: 31,
    probe: 'Building a digest for a week where nothing expires',
    read: 'Reading the task: a weekly list of what expires soon',
    reviewer: Maya,
    title: 'Expiry digest',
  },
  {
    branch: 'barcode-cache',
    build: 'Writing a small cache, and a spec that it expires',
    buildDrama: ['types'],
    dev: Theo,
    file: 'packages/pantry/src/barcode.mts',
    files: ['packages/pantry/src/barcode.mts', 'packages/pantry/tests/barcode.test.mts'],
    finding: 'A failed lookup gets remembered as missing forever',
    findings: [['high', 'a failed lookup is cached forever']],
    fix: 'Never caching a lookup that failed',
    fixDrama: ['lint'],
    insight: 'The same barcode is fetched again on every scan',
    issue: 8,
    issueTitle: 'Barcode lookup cache',
    mergeAt: 47.8,
    number: 32,
    probe: 'Scanning the same barcode twice in a row',
    read: 'Reading the task: remember barcodes already looked up',
    reviewer: Jonas,
    title: 'Barcode lookup cache',
  },
];

const Shas = [
  'a41c9e2',
  '3b7d0f5',
  '8e2a6c1',
  '6c0f9d3',
  'c3d8e11',
  'e7a2b90',
  '5d1f0c4',
  '0b9a7e3',
];
const FixShas = [
  '71d4e2a',
  'f13b2c9',
  '2ad7f40',
  'a90c3f7',
  'd2e64b8',
  '9be07d3',
  '4f2c1ab',
  'b85e3a6',
];

/**
 * Four developers at once, each with a fleet, reviewing each other, with the same kinds of trouble spread across them.
 */
export const buildTeam = (output: string): void => {
  const log = createLog({ seed: 20261212, session: Session, you: Maya });
  const {
    caption,
    emit,
    fix,
    guard,
    issue,
    merge,
    openPr,
    pr,
    pushed,
    queue,
    review,
    stage,
    unattended,
  } = log;
  const head = (dev: string, branch: string): string => `${dev}/${branch}`;

  // 0-4: the board as seeded.
  log.start('larder-team', Jonas, 24, [
    { login: Maya, name: 'Maya' },
    { login: Jonas, name: 'Jonas' },
    { login: Priya, name: 'Priya' },
    { login: Theo, name: 'Theo' },
  ]);
  emit(
    0.1,
    { kind: 'session.state', name: 'fleets', session: Session, state: 'working' },
    'sessions',
  );
  caption(0.2, 'Four developers. A week of ordinary work is waiting on each of them');

  Changes.forEach((change, index) =>
    issue(0.2 + index * 0.06, change.issue, {
      author: change.dev,
      labels: ['ready', index % 2 === 0 ? 'bug' : 'feature'],
      pullRequest: null,
      state: 'open',
      title: change.issueTitle,
    }),
  );
  issue(0.7, 9, {
    author: Theo,
    labels: ['needs-design'],
    pullRequest: null,
    state: 'open',
    title: 'Support several households in one pantry',
  });
  const linked: [number, string, string, number][] = [
    [10, 'Expiry window', Maya, 21],
    [11, 'Extract stock level', Jonas, 22],
    [12, 'Use stock level in the API', Priya, 23],
    [13, 'Formatted money as parts', Theo, 24],
  ];
  linked.forEach(([number, title, author, pullRequest], index) =>
    issue(0.8 + index * 0.05, number, {
      author,
      labels: ['ready'],
      pullRequest,
      state: 'open',
      title,
    }),
  );

  openPr(1.0, 21, 'Expiry window', Maya, head(Maya, 'expiry-window'), 10);
  openPr(
    1.1,
    22,
    'Extract stock level',
    Jonas,
    head(Jonas, 'extract-stock-level'),
    11,
    { checks: 'failing', children: [23], unresolvedThreads: 2 },
    '1 failing spec, 1 lint error',
  );
  stage(1.15, 22, 'ci', 'failed', 0, 'teammate', 'CI red: 1 failing spec, 1 lint error');
  openPr(1.2, 23, 'Use stock level in the API', Priya, head(Priya, 'use-stock-level-api'), 12, {
    base: head(Jonas, 'extract-stock-level'),
    unresolvedThreads: 1,
  });
  stage(1.25, 23, 'open', 'done', 4, 'teammate', 'stacked on #22, waits for its parent');
  openPr(1.3, 24, 'Formatted money as parts', Theo, head(Theo, 'money-formatting-v2'), 13);
  stage(1.35, 21, 'open', 'done', 4, 'you', 'waiting for review');
  stage(1.4, 24, 'open', 'done', 4, 'teammate', 'waiting for review');
  caption(2.0, 'Four changes are already open. One of them is failing its tests', 'warn');

  // 4-12: four prompts, twelve agents at once.
  const prompts: [string, string][] = [
    [Maya, 'Work my board: build what is ready, review Jonas, land what is green.'],
    [Jonas, 'Fix my red pull request, build my two issues, review Priya.'],
    [Priya, 'Take my ready issues and keep my stacked pull request up to date.'],
    [Theo, 'Build my two issues and review what Maya has open.'],
  ];
  prompts.forEach(([author, text], index) =>
    emit(4.0 + index * 0.18, { author, kind: 'human.input', text }, 'sessions'),
  );
  caption(3.0, 'Every fleet sits idle until its developer tells it what to do');
  caption(4.1, 'Each developer types one sentence, then takes their hands off the keyboard');
  unattended(4.8, 'Turned four sentences into jobs for four fleets');

  Changes.forEach((change, index) => {
    const from = 5.0 + index * 0.25;
    const to = 12.6 + index * 0.9;
    const id = `impl-${change.number}`;
    log.implementer({
      build: change.build,
      description: `Implement #${change.issue} ${change.issueTitle.toLowerCase()}`,
      dev: change.dev,
      drama: change.buildDrama,
      file: change.file,
      files: change.files,
      from,
      id,
      insight: change.insight,
      issue: change.issue,
      read: change.read,
      rules: 3 + (index % 2),
      to,
      tokens: 2_600_000 + index * 310_000,
    });
    pushed(to - 0.05, change.number, Shas[index]!, 'issue-implementer');
    openPr(
      to,
      change.number,
      change.title,
      change.dev,
      head(change.dev, change.branch),
      change.issue,
      {
        checks: 'none',
        isDraft: true,
      },
    );
    stage(to + 0.05, change.number, 'open', 'done', 4, 'agent', 'draft opened by the implementer');
    issue(to + 0.15, change.issue, { pullRequest: change.number });

    // A different developer's fleet reviews the draft.
    const reviewFrom = to + 0.4;
    const reviewTo = reviewFrom + 6.4;
    const count = change.findings.length;
    log.reviewer({
      description: `Review ${Name[change.dev]}'s #${change.number}`,
      dev: change.reviewer,
      files: change.files,
      finding: change.finding,
      from: reviewFrom,
      id: `rev-${change.number}`,
      probe: change.probe,
      problems: count,
      pullRequest: change.number,
      read: `Reading ${Name[change.dev]}'s change and everything that calls it`,
      to: reviewTo,
      tokens: 2_000_000 + index * 90_000,
      verdict: `Posting ${count === 1 ? '1 finding' : `${count} findings`} for ${Name[change.dev]}'s fleet`,
    });
    stage(
      reviewFrom + 0.1,
      change.number,
      'review',
      'active',
      1,
      'agent',
      `review by ${Name[change.reviewer]}'s fleet`,
      'reading',
    );
    stage(
      (reviewFrom + reviewTo) / 2,
      change.number,
      'review',
      'active',
      3,
      'agent',
      'drafting findings',
      'drafting',
    );
    review(reviewTo - 0.15, change.number, change.reviewer, 'COMMENT', change.findings);
    stage(
      reviewTo - 0.1,
      change.number,
      'review',
      'done',
      4,
      'agent',
      `${count} finding${count === 1 ? '' : 's'} to address`,
    );

    // The author's own fleet answers the review.
    const fixFrom = reviewTo + 0.3;
    const fixTo = fixFrom + 5.0;
    log.writer({
      description: `Address the review on #${change.number}`,
      dev: change.dev,
      drama: change.fixDrama,
      file: change.file,
      files: change.files,
      fix: change.fix,
      from: fixFrom,
      id: `writer-${change.number}`,
      pullRequest: change.number,
      read: `Reading what ${Name[change.reviewer]}'s fleet found on #${change.number}`,
      to: fixTo,
      tokens: 1_300_000 + index * 40_000,
    });
    stage(
      fixFrom + 0.1,
      change.number,
      'address',
      'active',
      1,
      'agent',
      'fixing the review findings',
      'fixing',
    );
    stage(
      (fixFrom + fixTo) / 2,
      change.number,
      'address',
      'active',
      3,
      'agent',
      'fixing the review findings',
      'checking',
    );
    pushed(fixTo - 0.2, change.number, FixShas[index]!, 'pr-writer');
    stage(
      fixTo - 0.1,
      change.number,
      'address',
      'done',
      4,
      'agent',
      `findings fixed in ${FixShas[index]}`,
    );
    const readyAt = fixTo + 0.3;
    pr(readyAt, change.number, { checks: 'pending', isDraft: false });
    stage(readyAt + 0.05, change.number, 'ci', 'active', 2, 'agent', 'CI running', 'waiting');

    // The reviewing fleet looks again, and approves.
    const againFrom = fixTo + 0.2;
    const againTo = againFrom + 3.2;
    log.quick({
      description: `Re-review #${change.number} after the fix`,
      dev: change.reviewer,
      files: change.files,
      from: againFrom,
      id: `again-${change.number}`,
      lines: [
        `Reading ${Name[change.dev]}'s fix against what we found`,
        count === 1
          ? 'The problem is gone, and a test now pins it'
          : `All ${count} problems are gone`,
        'Nothing left to fix: approving',
      ],
      model: 'opus',
      pullRequest: change.number,
      states: ['reading', 'checking the fix', 'approving'],
      station: 'review',
      to: againTo,
      tokens: 900_000 + index * 30_000,
      tools: ['Read', 'Bash', 'Read'],
      type: 'pr-reviewer',
    });
    review(againTo - 0.15, change.number, change.reviewer, 'APPROVE', []);
    pr(againTo - 0.1, change.number, { review: 'approved' });

    // Two of the eight fail the full test run, and their fleets repair them.
    const red = change.number === 29 || change.number === 31;
    if (red) {
      const failAt = readyAt + 1.7;
      pr(
        failAt,
        change.number,
        { checks: 'failing' },
        change.number === 29 ? '2 failing specs' : '1 failing spec',
      );
      stage(failAt + 0.05, change.number, 'ci', 'failed', 0, 'agent', 'CI red after the push');
      log.writer({
        description: `Fix the red test run on #${change.number}`,
        dev: change.dev,
        drama: ['tests'],
        file: change.file,
        files: change.files,
        fix:
          change.number === 29
            ? 'Sorting was not stable: fixing the comparison'
            : 'The digest test assumed a time zone: pinning it',
        from: failAt + 0.25,
        id: `cifix-${change.number}`,
        pullRequest: change.number,
        push: 'Pushing the repair and watching the run again',
        read: 'The full test run went red: reading the failure',
        station: 'ci',
        stay: true,
        to: failAt + 4.0,
        tokens: 1_100_000,
      });
      pushed(
        failAt + 3.7,
        change.number,
        change.number === 29 ? '7c2e9b1' : 'e05d4a7',
        'pr-writer',
      );
      pr(failAt + 3.8, change.number, { checks: 'pending' });
      pr(failAt + 5.3, change.number, { checks: 'passing' }, 'green after the repair');
      stage(failAt + 5.35, change.number, 'ci', 'fixed', 4, 'agent', 'CI green after the repair');
    } else {
      const greenAt = Math.min(38.4, readyAt + 3.6 + (index % 3) * 0.4);
      pr(greenAt, change.number, { checks: 'passing' });
      stage(greenAt + 0.05, change.number, 'ci', 'done', 4, 'agent', 'CI green, queued to land');
    }
  });
  caption(5.8, 'Eight agents pick up eight tasks at once: two for each developer');
  caption(9.6, 'Before it may write a file, each agent has to read the team rules for it', 'warn');
  caption(12.7, 'The first change is written, checked and opened as a draft', 'good');
  caption(20.6, "Every draft is reviewed by a different developer's fleet");
  caption(24.8, 'Each fleet fixes what the others found, and checks its own work');
  caption(30.3, 'The full test run failed on one change. Its fleet is already on it', 'bad');
  caption(33.2, 'The reviewing fleets look again at each fix, and approve');
  caption(36.0, 'Both failures are repaired. The full test run is green again', 'good');

  // Each fleet reviews a teammate's open change.
  log.reviewer({
    description: "Review Maya's #21",
    dev: Jonas,
    files: ['packages/pantry/src/expiry.mts', 'packages/pantry/tests/expiry.test.mts'],
    finding: 'The window ends a day early: that is a real bug',
    from: 6.0,
    id: 'rev-21',
    probe: 'Checking the window on the exact day an item expires',
    problems: 3,
    pullRequest: 21,
    read: "Reading Maya's expiry window change line by line",
    to: 15.5,
    tokens: 3_800_000,
    verdict: 'Writing up 3 problems, each with the line it is on',
  });
  stage(6.1, 21, 'review', 'active', 1, 'agent', "review by Jonas's fleet", 'reading');
  stage(11.0, 21, 'review', 'active', 3, 'agent', 'three findings, refuting each', 'refuting');
  log.reviewer({
    description: "Review Jonas's #22",
    dev: Maya,
    files: ['packages/pantry/src/stock-level.mts', 'packages/pantry/src/reorder.mts'],
    finding: 'The extraction is clean: nothing changes for callers',
    from: 8.0,
    id: 'rev-22',
    probe: 'Checking every caller still gets the same stock level',
    problems: 0,
    pullRequest: 22,
    read: "Reading Jonas's change while its tests get fixed",
    to: 15.0,
    tokens: 2_100_000,
    verdict: 'Approving, once the tests are green',
  });
  log.reviewer({
    description: "Review Priya's #23",
    dev: Theo,
    files: ['services/api/src/handlers.mts', 'services/api/src/serialize.mts'],
    finding: 'Same shape, fewer lines: nothing to fix',
    from: 6.6,
    id: 'rev-23',
    probe: 'Checking the API still answers with the same shape',
    problems: 0,
    pullRequest: 23,
    read: "Reading Priya's change, which sits on top of Jonas's",
    to: 12.2,
    tokens: 1_900_000,
    verdict: 'Approving',
  });
  log.reviewer({
    description: "Review Theo's #24",
    dev: Priya,
    files: ['packages/units/src/money.mts', 'packages/units/tests/money.test.mts'],
    finding: 'A design choice, not a bug: people should decide it',
    from: 6.3,
    id: 'rev-24',
    probe: 'This changes what formatMoney returns to every caller',
    problems: 1,
    pullRequest: 24,
    read: "Reading Theo's second money formatting change",
    to: 17.5,
    tokens: 2_900_000,
    verdict: 'Asking for changes, and leaving it open on purpose',
  });
  stage(6.4, 24, 'review', 'active', 1, 'agent', "review by Priya's fleet", 'reading');
  stage(12.4, 24, 'review', 'active', 3, 'agent', 'weighing a public API change', 'weighing');
  stage(6.7, 23, 'review', 'active', 1, 'agent', "review by Theo's fleet", 'reading');
  caption(7.2, "Each developer's fleet also starts reviewing a teammate's change");

  review(12.0, 23, Theo, 'APPROVE', []);
  pr(12.05, 23, { review: 'approved' });
  stage(12.1, 23, 'review', 'done', 4, 'agent', 'approved, no findings');

  // Jonas's fleet repairs his red pull request and answers its threads.
  log.writer({
    description: 'Fix CI on #22 and answer its threads',
    dev: Jonas,
    drama: ['tests'],
    file: 'packages/pantry/src/stock-level.mts',
    files: ['packages/pantry/src/stock-level.mts', 'packages/pantry/tests/stock-level.test.mts'],
    fix: 'The spec fails because a helper moved: fixing both',
    from: 6.9,
    id: 'writer-22',
    pullRequest: 22,
    push: 'Pushing the fix and replying on both comments',
    pushAt: 13.4,
    read: 'Reading the failing test and the 2 review comments',
    rules: 3,
    to: 16.6,
    tokens: 2_600_000,
  });
  unattended(7.1, 'Working unattended in the background on #22', 'writer-22');
  stage(7.0, 22, 'address', 'active', 1, 'agent', 'answering 2 threads, fixing red CI', 'reading');
  stage(10.5, 22, 'address', 'active', 3, 'agent', 'fixing 1 failing spec, 1 lint error', 'fixing');
  fix(11.2, 'writer-22', 22, 'Fixed the lint error that CI reported');
  pushed(13.4, 22, '4c1d2e0', 'pr-writer');
  pr(13.5, 22, { checks: 'pending', unresolvedThreads: 0 });
  emit(
    13.6,
    {
      kind: 'thread.replied',
      outcome: 'fixed',
      pullRequest: 22,
      sha: '4c1d2e0',
      text: 'use stockLevelOf in reorder',
    },
    'github',
  );
  emit(
    13.8,
    {
      kind: 'thread.replied',
      outcome: 'fixed',
      pullRequest: 22,
      sha: '4c1d2e0',
      text: 'name the threshold constant',
    },
    'github',
  );
  stage(13.9, 22, 'address', 'done', 4, 'agent', 'two threads fixed in 4c1d2e0, resolved');
  stage(14.0, 22, 'ci', 'active', 3, 'agent', 'CI running on 4c1d2e0', 'waiting');
  review(14.8, 22, Maya, 'APPROVE', []);
  pr(14.85, 22, { review: 'approved' });
  pr(16.3, 22, { checks: 'passing' }, 'green after the fix');
  stage(16.35, 22, 'ci', 'fixed', 4, 'agent', 'CI green after fix 4c1d2e0');
  caption(16.4, "Jonas's failing tests are green again. He never touched them", 'good');

  // Priya's stacked change follows its parent, and declines a comment that is wrong.
  log.quick({
    description: 'Answer the thread on #23 and restack it',
    dev: Priya,
    files: ['services/api/src/handlers.mts'],
    from: 13.5,
    id: 'writer-23a',
    lines: [
      'A reviewer asked to cache stock level in the route',
      'That would serve stale counts: declining with reasons',
      "Jonas's change moved: putting this on top of it",
    ],
    pullRequest: 23,
    states: ['reading', 'replying', 'restacking', 'pushing'],
    station: 'fix',
    then: [14.3, 'rebase'],
    to: 15.4,
    tokens: 600_000,
    type: 'pr-writer',
  });
  stage(13.6, 23, 'address', 'active', 2, 'agent', 'answering 1 thread', 'reading');
  emit(
    14.0,
    {
      kind: 'thread.replied',
      outcome: 'declined',
      pullRequest: 23,
      sha: null,
      text: 'caching would serve stale counts',
    },
    'github',
  );
  stage(14.1, 23, 'address', 'done', 4, 'agent', '1 comment declined with reasons');
  unattended(14.25, 'Noticed the parent of #23 moved: restacking it unasked');
  stage(
    14.35,
    23,
    'rebase',
    'active',
    2,
    'agent',
    "parent pushed, restacking onto #22's new head",
    'restacking',
  );
  pushed(15.0, 23, '9be07d3', 'pr-writer', true);
  stage(15.1, 23, 'rebase', 'done', 4, 'agent', 'restacked onto #22 (9be07d3)');
  stage(16.8, 23, 'ci', 'done', 4, 'agent', 'CI green, waits for its parent to land');
  caption(14.6, "Priya's change re-attached itself when the change beneath it moved");

  // Three real bugs in Maya's change; her own fleet fixes them, and the second review approves.
  review(15.3, 21, Jonas, 'REQUEST_CHANGES', [
    ['high', 'off-by-one: the window ends a day before expiry'],
    ['medium', 'unsafe cast of the parsed date to Date'],
    ['medium', 'the expiry boundary test is skipped'],
  ]);
  pr(15.35, 21, { review: 'changes-requested', unresolvedThreads: 3 });
  stage(15.4, 21, 'review', 'failed', 0, 'agent', 'changes requested · 3 findings');
  caption(15.4, "Jonas's reviewer agent found 3 bugs in Maya's change", 'warn');
  log.writer({
    description: 'Fix the 3 findings on #21',
    dev: Maya,
    drama: ['tests', 'lint'],
    file: 'packages/pantry/src/expiry.mts',
    files: ['packages/pantry/src/expiry.mts', 'packages/pantry/tests/expiry.test.mts'],
    fix: 'Ending the window on the expiry day, not before it',
    from: 16.2,
    id: 'writer-21',
    pullRequest: 21,
    push: 'Test switched back on: pushing and replying on all 3',
    read: "Reading the 3 problems Jonas's fleet found",
    rules: 3,
    to: 23.4,
    tokens: 2_200_000,
  });
  stage(16.3, 21, 'address', 'active', 1, 'agent', 'fixing 3 findings', 'fixing');
  pushed(23.0, 21, '71d4e2a', 'pr-writer');
  pr(23.05, 21, { checks: 'pending', unresolvedThreads: 0 });
  stage(23.1, 21, 'address', 'done', 4, 'agent', '3 findings fixed in 71d4e2a');
  caption(23.1, "Maya's own fleet fixed all 3 bugs. She was never asked", 'good');
  unattended(23.4, 'Saw the fix for #21 arrive: started a second review on its own');
  log.reviewer({
    description: 'Re-review #21 after the fix',
    dev: Jonas,
    files: ['packages/pantry/src/expiry.mts', 'packages/pantry/tests/expiry.test.mts'],
    finding: 'All 3 problems are gone, and the test is back on',
    from: 23.6,
    id: 'rereview-21',
    probe: 'Running the expiry window on the last day again',
    problems: 0,
    pullRequest: 21,
    read: 'Reading the fix against the 3 findings',
    to: 27.0,
    tokens: 1_600_000,
    verdict: 'Approving',
  });
  stage(23.7, 21, 'review', 'active', 1, 'agent', 're-review of 71d4e2a', 'reading');
  review(26.8, 21, Jonas, 'APPROVE', []);
  pr(26.85, 21, { review: 'approved' });
  stage(26.9, 21, 'review', 'fixed', 4, 'agent', 're-review flipped to approve');
  caption(26.9, 'The second review passes: the 3 bugs are gone', 'good');
  pr(27.8, 21, { checks: 'passing' });
  stage(27.85, 21, 'ci', 'done', 4, 'agent', 'CI green, queued to land');

  // A design disagreement is left for people.
  review(17.3, 24, Priya, 'REQUEST_CHANGES', [
    ['high', "changes formatMoney's public return type"],
  ]);
  pr(17.35, 24, { review: 'changes-requested', unresolvedThreads: 1 });
  stage(17.4, 24, 'review', 'failed', 0, 'agent', 'design finding: public return type');
  emit(
    18.0,
    {
      by: 'autopilot',
      chosen: 'leave #24 open for people to settle',
      kind: 'decision',
      question: '#24, a public API change',
    },
    'scenario',
  );
  pr(18.1, 24, { leftOpen: true });
  caption(18.1, 'One change is a design argument, so the agents leave it for people to settle');

  guard(28.6, 'checkout-selection', 'deny', 'Bash', 'push to main refused', 'writer-31');
  log.say(28.65, 'writer-31', 'Push to main was refused: using the branch instead');
  caption(28.6, 'A safety rule stopped an agent from changing the main branch directly', 'bad');

  log.writer({
    description: 'Pin the >= boundary on #25',
    dev: Maya,
    file: 'packages/pantry/tests/stock-level.test.mts',
    files: ['packages/pantry/tests/stock-level.test.mts'],
    fix: 'Writing a spec that pins the alert at the threshold',
    from: 21.0,
    id: 'tests-25',
    pullRequest: 25,
    push: 'It fails on the old code and passes on the new',
    read: 'Reading the threshold fix to find what needs pinning',
    rules: 3,
    stay: true,
    to: 24.6,
    tokens: 1_000_000,
    type: 'test-writer',
  });
  log.writer({
    description: 'Spec the failed lookup on #32',
    dev: Theo,
    file: 'packages/pantry/tests/barcode.test.mts',
    files: ['packages/pantry/tests/barcode.test.mts'],
    fix: 'Writing a spec that a failed lookup is tried again',
    from: 30.6,
    id: 'tests-32',
    pullRequest: 32,
    push: 'It passes: a failure is never remembered',
    read: 'Reading the cache to find the case nobody tested',
    rules: 2,
    stay: true,
    to: 33.8,
    tokens: 900_000,
    type: 'test-writer',
  });

  log.quick({
    description: 'Land prep: confirm heads and checks',
    dev: Maya,
    files: ['.github/workflows/ci.yml'],
    from: 36.6,
    id: 'prep-land',
    lines: [
      'Confirming every change is approved and green',
      'Two edit the same function: they go one at a time',
      'Working out a safe order to ship them in',
    ],
    pullRequest: 28,
    states: ['reading', 'checking', 'ordering'],
    station: 'ci',
    to: 40.2,
    tokens: 500_000,
    type: 'pr-writer',
  });
  emit(
    38.8,
    {
      by: 'autopilot',
      chosen: 'ship smallest first, colliding pair last',
      kind: 'decision',
      question: 'the land order',
    },
    'scenario',
  );
  caption(38.8, 'The fleets agree a safe order to ship everything in');
  queue(38.9, [28, 22, 23, 21, 25, 29, 26, 31, 27, 32, 30]);
  pr(39.6, 26, { conflict: 'packages/pantry/src/reorder.mts' });
  pr(39.65, 30, { conflict: 'packages/pantry/src/reorder.mts' });
  caption(39.7, "Two developers' changes touched the same code", 'warn');

  // 40-51: the land train.
  const byNumber = new Map(Changes.map(change => [change.number, change]));
  const land = (number: number, at: number, issueNumber: number): void => {
    stage(at - 0.7, number, 'rebase', 'skipped', 0, 'agent', 'up to date with main');
    merge(at, number, issueNumber);
  };
  land(28, 40.6, 4);
  caption(40.6, 'Shipped. The merge train lands the changes one at a time, in order', 'good');
  land(22, 41.4, 11);
  pr(41.5, 23, { base: 'main', behindBase: 1 });
  pr(41.52, 22, { children: [] });
  log.quick({
    description: 'Retarget #23 to main and rebase',
    dev: Priya,
    files: ['services/api/src/handlers.mts'],
    from: 41.55,
    id: 'writer-23b',
    lines: ['Its parent shipped: moving this onto the main line'],
    pullRequest: 23,
    states: ['rebasing', 'pushing'],
    station: 'rebase',
    to: 42.1,
    tokens: 400_000,
    tools: ['Bash', 'Bash'],
    type: 'pr-writer',
  });
  stage(41.6, 23, 'rebase', 'active', 2, 'agent', 'parent merged, retargeted to main', 'rebasing');
  pushed(41.9, 23, '2ad7f41', 'pr-writer', true);
  pr(41.95, 23, { behindBase: 0 });
  stage(42.0, 23, 'rebase', 'done', 4, 'agent', 'rebased onto main (2ad7f41)');
  stage(42.05, 23, 'ci', 'done', 4, 'agent', 'CI green');
  caption(
    41.9,
    'A change built on another moved itself onto the main line when its parent shipped',
  );
  merge(42.6, 23, 12);
  land(21, 43.2, 10);
  for (const number of [25, 29, 26, 31]) {
    land(number, byNumber.get(number)!.mergeAt, byNumber.get(number)!.issue);
  }

  // A change that fell behind is brought up to date.
  pr(44.0, 27, { behindBase: 3 });
  unattended(44.02, 'Noticed #27 fell behind: bringing it up to date unasked');
  log.quick({
    description: 'Rebase #27, behind main by 3',
    dev: Jonas,
    files: ['services/api/src/handlers.mts'],
    from: 44.05,
    id: 'writer-27b',
    lines: [
      'This change fell 3 behind the main line',
      'Replayed on top, pushed with the safe overwrite',
    ],
    pullRequest: 27,
    states: ['rebasing', 'pushing', 'waiting on CI'],
    station: 'rebase',
    then: [44.9, 'ci'],
    to: 45.3,
    tokens: 500_000,
    type: 'pr-writer',
  });
  stage(44.1, 27, 'rebase', 'active', 2, 'agent', 'behind by 3, automatic rebase', 'rebasing');
  pushed(44.85, 27, 'a90c3f8', 'pr-writer', true);
  pr(44.9, 27, { behindBase: 0, checks: 'pending' });
  stage(44.95, 27, 'rebase', 'done', 4, 'agent', 'rebased, pinned force push a90c3f8');
  caption(44.2, 'A change fell behind, so an agent brought it up to date');
  pr(46.3, 27, { checks: 'passing' });
  stage(46.35, 27, 'ci', 'done', 4, 'agent', 'CI green after the rebase');
  merge(47.0, 27, 3);
  land(32, 47.8, 8);

  // Two developers' changes collide; a resolver untangles them.
  stage(45.5, 30, 'rebase', 'failed', 0, 'agent', 'conflict in reorder.mts after #26 merged');
  caption(45.6, 'Two changes touched the same code, so an agent is untangling them', 'warn');
  log.quick({
    description: 'Rebase #30 onto main after #26',
    dev: Priya,
    files: ['packages/pantry/src/reorder.mts'],
    from: 45.7,
    id: 'writer-30b',
    lines: [
      "Maya's change landed in the same function first",
      'Replaying this change on top of it',
    ],
    pullRequest: 30,
    states: ['rebasing', 'waiting on the resolver', 'pushing'],
    station: 'rebase',
    to: 47.5,
    tokens: 800_000,
    type: 'pr-writer',
  });
  log.quick({
    description: 'Settle reorderQuantityOf in reorder.mts',
    dev: Priya,
    files: ['packages/pantry/src/reorder.mts'],
    from: 45.8,
    gate: {
      at: 45.95,
      every: 0.3,
      file: 'packages/pantry/src/reorder.mts',
      rules: [Rules.changeScope, Rules.signatures],
    },
    id: 'resolver-30',
    lines: [
      'Both changes rewrote the same function',
      "Keeping Maya's round-up and the dry run together",
      'Untangled: both behaviours survive',
    ],
    pullRequest: 30,
    states: ['reading', 'reading rules', 'untangling'],
    station: 'rebase',
    to: 47.2,
    tokens: 600_000,
    tools: ['Read', 'Edit', 'Read'],
    type: 'conflict-resolver',
  });
  stage(
    45.9,
    30,
    'rebase',
    'active',
    2,
    'agent',
    'resolver settling reorderQuantityOf',
    'resolving',
  );
  guard(46.5, 'pr-claim-gate', 'deny', 'Bash', 'unpinned force push refused', 'writer-30b');
  log.say(46.55, 'writer-30b', 'Unsafe overwrite refused: pinning the exact commit');
  caption(46.6, 'A safety rule refused an unsafe overwrite of shared history', 'bad');
  pushed(47.3, 30, 'd2e64b9', 'pr-writer', true);
  pr(47.35, 30, { checks: 'pending', conflict: '' });
  stage(47.4, 30, 'rebase', 'fixed', 4, 'agent', 'rebased; resolver settled reorder.mts');
  caption(47.9, "Untangled. Both developers' changes survive", 'good');
  pr(48.9, 30, { checks: 'passing' });
  stage(48.95, 30, 'ci', 'done', 4, 'agent', 'CI green on d2e64b9');
  merge(49.6, 30, 6);
  caption(
    49.8,
    'Eleven changes shipped by four fleets. One is left for people, on purpose',
    'good',
  );

  // 51-55: the summary.
  emit(
    51.0,
    { kind: 'session.state', name: 'fleets', session: Session, state: 'done' },
    'sessions',
  );
  emit(55.0, { kind: 'run.finished' }, 'scenario');

  log.finish(output, 55);
};
