import type { Severity } from '../../src/events.ts';

import { createLog, Rules } from './log.ts';

const You = 'nickmflorin';
const Teammate = 'nicksfriend-ai';
const Session = 'autopilot-larder';

const Files = {
  api: ['services/api/src/handlers.mts', 'services/api/src/serialize.mts'],
  cli: ['clis/larder/src/commands/restock.mts', 'clis/larder/src/commands/list.mts'],
  pantry: [
    'packages/pantry/src/reorder.mts',
    'packages/pantry/src/stock-level.mts',
    'packages/pantry/src/expiry.mts',
    'packages/pantry/tests/reorder.test.mts',
  ],
  units: [
    'packages/units/src/money.mts',
    'packages/units/src/quantity.mts',
    'packages/units/tests/money.test.mts',
  ],
};

/**
 * One developer and a teammate: the 55-second beats of PLAN.md section 0.2.
 */
export const buildSingle = (output: string): void => {
  const log = createLog({ seed: 20261211, session: Session, you: You });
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

  // 0-4: the board as seeded.
  log.start('larder-fleet', Teammate, 8, [
    { login: You, name: 'Presenter' },
    { login: Teammate, name: 'Teammate' },
  ]);
  emit(
    0.1,
    { kind: 'session.state', name: 'autopilot', session: Session, state: 'working' },
    'sessions',
  );
  caption(0.2, 'A week of ordinary work is waiting: tasks to build, and changes to review');

  const yourIssues: [number, string, string[]][] = [
    [1, 'An item exactly at its threshold is not flagged for reorder', ['ready', 'bug']],
    [2, 'Round the reorder quantity up to the case size', ['ready', 'feature']],
    [3, 'Add a shopping list endpoint to the API', ['ready', 'feature']],
    [4, 'Convert grams to ounces', ['ready', 'feature']],
    [5, 'Support several households in one pantry', ['needs-design']],
  ];
  yourIssues.forEach(([number, title, labels], index) =>
    issue(0.2 + index * 0.1, number, {
      author: You,
      labels,
      pullRequest: null,
      state: 'open',
      title,
    }),
  );
  const linkedIssues: [number, string, string, number][] = [
    // The titles Seed files the issues under, so the board matches the seeded repository.
    [6, 'Format amounts under one major unit in minor units', Teammate, 11],
    [7, 'List the items that expire within a number of days', Teammate, 12],
    [8, 'Expose formatted money as its parts', Teammate, 13],
    [9, "Extract an item's stock level into the pantry package", You, 14],
    [10, 'Report the stock status from the API', You, 15],
  ];
  linkedIssues.forEach(([number, title, author, pullRequest], index) =>
    issue(0.7 + index * 0.1, number, {
      author,
      labels: ['ready'],
      pullRequest,
      state: 'open',
      title,
    }),
  );

  openPr(
    1.0,
    11,
    'Money in minor units',
    Teammate,
    'nicksfriend-ai/money-minor-units',
    6,
  );
  openPr(1.1, 12, 'Expiry window', Teammate, 'nicksfriend-ai/expiry-window', 7);
  openPr(1.2, 13, 'Formatted money as parts', Teammate, 'nicksfriend-ai/money-formatting-v2', 8);
  openPr(
    1.3,
    14,
    'Extract stock level',
    You,
    'nickmflorin/extract-stock-level',
    9,
    { checks: 'failing', children: [15], unresolvedThreads: 2 },
    '1 failing spec, 1 lint error',
  );
  stage(1.35, 14, 'ci', 'failed', 0, 'you', 'CI red: 1 failing spec, 1 lint error');
  openPr(1.4, 15, 'Use stock level in the API', You, 'nickmflorin/use-stock-level-api', 10, {
    base: 'nickmflorin/extract-stock-level',
    unresolvedThreads: 1,
  });
  stage(1.45, 15, 'open', 'done', 4, 'you', 'stacked on #14, waits for its parent');
  stage(1.5, 11, 'open', 'done', 4, 'teammate', 'waiting for review');
  stage(1.55, 12, 'open', 'done', 4, 'teammate', 'waiting for review');
  stage(1.6, 13, 'open', 'done', 4, 'teammate', 'waiting for review');
  caption(2.0, 'Five changes are already open. One of them is failing its tests', 'warn');
  emit(
    2.6,
    { kind: 'session.state', name: 'autopilot', session: Session, state: 'working' },
    'sessions',
  );
  emit(
    3.5,
    {
      branch: 'main',
      detail: { pullRequests: [14, 15] },
      event: 'owned',
      kind: 'ledger',
      session: Session,
    },
    'ledger',
  );

  // 4-12: one prompt, seven agents at once.
  emit(
    4.2,
    {
      author: You,
      kind: 'human.input',
      text: 'Work the board: build every ready issue, review the teammate, fix what is red, land what is green.',
    },
    'sessions',
  );
  caption(3.1, 'The agents sit idle until someone tells them what to do');
  caption(4.2, 'The developer types one sentence, then takes their hands off the keyboard');
  unattended(4.7, 'Turned one sentence into jobs for the whole board');

  log.implementer({
    build: 'Writing the fix, and a spec at exactly the threshold',
    description: 'Implement #1 low-stock threshold boundary',
    dev: You,
    drama: ['tests'],
    file: 'packages/pantry/src/stock-level.mts',
    files: Files.pantry,
    from: 5.0,
    id: 'impl-1',
    insight: 'Found it: the check uses > where it needs >=',
    issue: 1,
    read: 'The task: the low-stock alert misses the boundary',
    to: 14.6,
    tokens: 3_400_000,
  });
  log.implementer({
    build: 'Writing the round-up, with specs for odd case sizes',
    description: 'Implement #2 round up to the case size',
    dev: You,
    drama: ['lint'],
    file: 'packages/pantry/src/reorder.mts',
    files: Files.pantry,
    from: 5.3,
    id: 'impl-2',
    insight: 'The reorder maths all lives in one function',
    issue: 2,
    read: 'Reading the task: round reorders up to a full case',
    rules: 4,
    to: 15.8,
    tokens: 3_100_000,
  });
  log.implementer({
    build: 'Writing the handler, the serializer and their specs',
    description: 'Implement #3 shopping list endpoint',
    dev: You,
    drama: ['types', 'lint'],
    file: 'services/api/src/handlers.mts',
    files: [...Files.pantry, ...Files.api],
    from: 5.6,
    id: 'impl-3',
    insight: 'The list is everything below its reorder level',
    issue: 3,
    read: 'Reading the task: a shopping list for the pantry',
    rules: 4,
    to: 17.6,
    tokens: 4_600_000,
  });
  log.implementer({
    build: 'Writing toOunces, and a spec for the rounding',
    description: 'Implement #4 grams to ounces',
    dev: You,
    file: 'packages/units/src/quantity.mts',
    files: [...Files.units, ...Files.cli],
    from: 5.9,
    id: 'impl-4',
    insight: 'There is already a quantity type to build this on',
    issue: 4,
    read: 'Reading the task: convert grams to ounces',
    to: 12.8,
    tokens: 1_900_000,
  });
  caption(5.6, 'Four agents each pick up a task and start writing the change');

  log.reviewer({
    description: "Review the teammate's #11",
    dev: You,
    files: Files.units,
    finding: 'Rounding is right, and callers still get text back',
    from: 6.2,
    id: 'rev-11',
    probe: 'Checking how it rounds half a cent',
    problems: 0,
    pullRequest: 11,
    to: 13.8,
    tokens: 2_200_000,
    verdict: 'Nothing to fix here: approving',
  });
  log.reviewer({
    description: "Review the teammate's #12",
    dev: You,
    files: Files.pantry,
    finding: 'The window ends a day early: that is a real bug',
    from: 6.5,
    id: 'rev-12',
    probe: 'Checking the window on the exact day an item expires',
    problems: 3,
    pullRequest: 12,
    to: 17.0,
    tokens: 3_800_000,
    verdict: 'Writing up 3 problems, each with the line it is on',
  });
  log.reviewer({
    description: "Review the teammate's #13",
    dev: You,
    files: Files.units,
    finding: 'A design choice, not a bug: people should decide it',
    from: 6.8,
    id: 'rev-13',
    probe: 'This changes what formatMoney returns to every caller',
    problems: 1,
    pullRequest: 13,
    to: 20.0,
    tokens: 2_900_000,
    verdict: 'Asking for changes, and leaving it open on purpose',
  });
  for (const [number, from] of [
    [11, 6.2],
    [12, 6.5],
    [13, 6.8],
  ] as const) {
    stage(
      from + 0.1,
      number,
      'review',
      'active',
      1,
      'agent',
      'reviewing against the rule corpus',
      'reading',
    );
    stage(
      from + 2.6,
      number,
      'review',
      'active',
      2,
      'agent',
      'reading the diff and its callers',
      'reading',
    );
  }
  caption(7.2, "Three more agents start reviewing a teammate's changes");
  caption(9.6, 'Before it may write a file, each agent has to read the team rules for it', 'warn');
  stage(11.0, 11, 'review', 'active', 3, 'agent', 'drafting the review', 'drafting');
  stage(11.6, 12, 'review', 'active', 3, 'agent', 'three findings, refuting each', 'refuting');
  stage(12.4, 13, 'review', 'active', 3, 'agent', 'weighing a public API change', 'weighing');

  log.reviewer({
    description: 'Rule slice for #12',
    dev: You,
    files: Files.pantry,
    finding: 'A switched-off test breaks the rule on skipped specs',
    from: 9.5,
    id: 'rule-12',
    probe: 'One spec in this change has been switched off',
    problems: 1,
    pullRequest: 12,
    read: 'Reading the testing rules against this change',
    to: 13.0,
    tokens: 900_000,
    type: 'pr-rule-reviewer',
    verdict: 'Handing 1 finding back to the reviewer',
  });

  // 12-22: four drafts appear and link to their issues; three reviews post.
  const drafts: [number, number, string, string, number, string][] = [
    [16, 4, 'Grams to ounces', 'nickmflorin/grams-to-ounces', 12.8, 'a41c9e2'],
    [17, 1, 'Low-stock threshold', 'nickmflorin/low-stock-threshold', 14.6, '3b7d0f5'],
    [18, 2, 'Round up to case size', 'nickmflorin/round-to-case-size', 15.8, '8e2a6c1'],
    [19, 3, 'Add a shopping list endpoint to the API', 'nickmflorin/shopping-list-endpoint', 17.6, '6c0f9d3'],
  ];
  for (const [number, issueNumber, title, head, beat, sha] of drafts) {
    pushed(beat - 0.05, number, sha, 'issue-implementer');
    openPr(beat, number, title, You, head, issueNumber, { checks: 'none', isDraft: true });
    stage(beat + 0.05, number, 'open', 'done', 4, 'agent', 'draft opened by the implementer');
    issue(beat + 0.15, issueNumber, { pullRequest: number });
  }
  caption(12.8, 'The first change is written, checked and opened as a draft', 'good');

  const selfReviews: {
    files: string[];
    finding: string;
    findings: [Severity, string][];
    from: number;
    number: number;
    probe: string;
    to: number;
  }[] = [
    {
      files: [...Files.units, ...Files.cli],
      finding: 'Rounding to two places loses a sliver of an ounce',
      findings: [['low', 'rounding to two places drops 0.005 oz']],
      from: 13.2,
      number: 16,
      probe: 'Converting a few awkward weights by hand to compare',
      to: 23.5,
    },
    {
      files: Files.pantry,
      finding: 'The boundary is fixed, but zero stock has no test',
      findings: [
        ['medium', 'threshold compares with > instead of >='],
        ['low', 'no case for zero stock'],
      ],
      from: 15.0,
      number: 17,
      probe: 'Trying the alert just below, at, and above the line',
      to: 24.5,
    },
    {
      files: Files.pantry,
      finding: 'A case size of 0 would divide by zero',
      findings: [['medium', 'case size of 0 divides by zero']],
      from: 16.2,
      number: 18,
      probe: 'Feeding the round-up a case size of zero',
      to: 25.8,
    },
    {
      files: [...Files.pantry, ...Files.api],
      finding: 'An empty pantry makes it answer with an error',
      findings: [
        ['medium', 'endpoint returns 500 for an empty pantry'],
        ['low', 'list order is unstable'],
      ],
      from: 18.0,
      number: 19,
      probe: 'Asking the new endpoint about an empty pantry',
      to: 27.2,
    },
  ];
  for (const self of selfReviews) {
    const { findings, from, number, to } = self;
    log.reviewer({
      description: `Self-review of draft #${number}`,
      dev: You,
      files: self.files,
      finding: self.finding,
      from,
      id: `self-${number}`,
      probe: self.probe,
      problems: findings.length,
      pullRequest: number,
      read: 'Reviewing our own draft before a person has to',
      to,
      tokens: 2_100_000 + number * 37_000,
      verdict: `Posting ${findings.length === 1 ? '1 finding' : `${findings.length} findings`} for the fleet to fix`,
    });
    stage(from + 0.1, number, 'review', 'active', 1, 'agent', 'self-review', 'reading');
    stage(
      (from + to) / 2,
      number,
      'review',
      'active',
      3,
      'agent',
      'self-review, drafting findings',
      'drafting',
    );
    review(to - 0.15, number, You, 'COMMENT', findings);
    stage(to - 0.1, number, 'review', 'done', 4, 'agent', `${findings.length} findings to address`);
  }

  review(13.6, 11, You, 'APPROVE', []);
  pr(13.65, 11, { review: 'approved' });
  stage(13.7, 11, 'review', 'done', 4, 'agent', 'approved, no findings');
  stage(14.2, 11, 'address', 'skipped', 0, 'agent', 'nothing to address');
  stage(14.3, 11, 'ci', 'done', 4, 'agent', 'approved, CI green, queued to land');
  caption(13.9, "A reviewer agent approved a teammate's change: nothing to fix", 'good');

  log.quick({
    description: 'Try to break the off-by-one claim on #12',
    dev: You,
    files: Files.pantry,
    from: 14.0,
    id: 'refute-12',
    lines: [
      'Trying to prove the day-early bug is not real',
      'Ran it for an item expiring today: the bug is real',
      'Could not break the finding: it stands',
    ],
    pullRequest: 12,
    states: ['reading', 'testing the claim', 'reporting'],
    station: 'review',
    to: 16.2,
    tokens: 700_000,
    tools: ['Read', 'Bash', 'Read'],
    type: 'pr-finding-refuter',
  });
  caption(15.2, 'Agents review their own drafts too, before any person has to', 'info');

  review(16.8, 12, You, 'REQUEST_CHANGES', [
    ['high', 'off-by-one: the window ends a day before expiry'],
    ['medium', 'unsafe cast of the parsed date to Date'],
    ['medium', 'the expiry boundary test is skipped'],
  ]);
  pr(16.85, 12, { review: 'changes-requested', unresolvedThreads: 3 });
  stage(16.9, 12, 'review', 'failed', 0, 'agent', 'changes requested · 3 findings');
  caption(16.9, "A reviewer agent found 3 bugs in a teammate's change", 'warn');

  review(19.8, 13, You, 'REQUEST_CHANGES', [['high', "changes formatMoney's public return type"]]);
  pr(19.85, 13, { review: 'changes-requested', unresolvedThreads: 1 });
  stage(19.9, 13, 'review', 'failed', 0, 'agent', 'design finding: public return type');
  emit(
    20.4,
    {
      by: 'autopilot',
      chosen: 'leave #13 open for people to settle',
      kind: 'decision',
      question: '#13, a public API change',
    },
    'scenario',
  );
  pr(20.5, 13, { leftOpen: true });
  caption(20.4, 'One change is a design decision, so the agents leave it for people to settle');
  emit(
    21.0,
    {
      by: 'autopilot',
      chosen: 'land #11 under a named takeover',
      kind: 'decision',
      question: "the teammate's approved #11",
    },
    'scenario',
  );

  // 22-32: fixes on the drafts, red CI goes green, the stacked PR restacks, a guardrail refuses main.
  log.writer({
    description: 'Fix CI on #14 and answer its threads',
    dev: You,
    drama: ['tests'],
    file: 'packages/pantry/src/stock-level.mts',
    files: [...Files.pantry, ...Files.api],
    fix: 'The spec fails because a helper moved: fixing both',
    from: 18.5,
    id: 'writer-14',
    pullRequest: 14,
    push: 'Pushing the fix and replying on both comments',
    pushAt: 25.2,
    read: 'Reading the failing test and the 2 review comments',
    rules: 3,
    to: 28.2,
    tokens: 2_600_000,
  });
  unattended(18.7, 'Working unattended in the background on #14', 'writer-14');
  stage(
    18.6,
    14,
    'address',
    'active',
    1,
    'agent',
    'answering 2 threads from the teammate',
    'reading',
  );
  stage(22.5, 14, 'address', 'active', 3, 'agent', 'fixing 1 failing spec, 1 lint error', 'fixing');
  caption(22.3, 'An agent is repairing the change whose tests were failing');
  fix(23.4, 'writer-14', 14, 'Fixed the lint error that CI reported');
  pushed(25.2, 14, '4f2c1ab', 'pr-writer');
  pr(25.3, 14, { checks: 'pending', unresolvedThreads: 0 });
  emit(
    25.4,
    {
      kind: 'thread.replied',
      outcome: 'fixed',
      pullRequest: 14,
      sha: '4f2c1ab',
      text: 'use stockLevelOf in reorder',
    },
    'github',
  );
  emit(
    25.6,
    {
      kind: 'thread.replied',
      outcome: 'fixed',
      pullRequest: 14,
      sha: '4f2c1ab',
      text: 'name the threshold constant',
    },
    'github',
  );
  stage(25.7, 14, 'address', 'done', 4, 'agent', 'two threads fixed in 4f2c1ab, resolved');
  stage(25.8, 14, 'ci', 'active', 3, 'agent', 'CI running on 4f2c1ab', 'waiting');
  caption(25.5, 'It fixed the tests and answered both review comments itself', 'good');

  log.quick({
    description: 'Answer the thread on #15 and restack it',
    dev: You,
    files: Files.api,
    from: 25.4,
    id: 'writer-15a',
    lines: [
      'A reviewer asked to cache stock level in the route',
      'That would serve stale counts: declining with reasons',
      'Its parent changed: moving this on top of the new one',
    ],
    pullRequest: 15,
    states: ['reading', 'replying', 'restacking', 'pushing'],
    station: 'fix',
    then: [26.35, 'rebase'],
    to: 27.4,
    tokens: 600_000,
    type: 'pr-writer',
  });
  stage(
    25.5,
    15,
    'address',
    'active',
    2,
    'agent',
    'answering 1 thread from the teammate',
    'reading',
  );
  emit(
    26.0,
    {
      kind: 'thread.replied',
      outcome: 'declined',
      pullRequest: 15,
      sha: null,
      text: 'caching would serve stale counts',
    },
    'github',
  );
  stage(
    26.1,
    15,
    'address',
    'done',
    4,
    'agent',
    '1 comment declined with reasons, left for the teammate',
  );
  caption(26.9, 'An agent pushed back on a review comment that was wrong, and said why');
  unattended(26.3, 'Noticed the parent of #15 moved: restacking it unasked');
  stage(
    26.4,
    15,
    'rebase',
    'active',
    2,
    'agent',
    "parent pushed, restacking onto #14's new head",
    'restacking',
  );
  pushed(27.0, 15, '9be07d3', 'pr-writer', true);
  stage(27.1, 15, 'rebase', 'done', 4, 'agent', 'restacked onto #14 (9be07d3)');
  stage(28.6, 15, 'ci', 'done', 4, 'agent', 'CI green, waits for its parent to land');

  pr(28.0, 14, { checks: 'passing' }, 'green after the fix');
  stage(28.05, 14, 'ci', 'fixed', 4, 'agent', 'CI green after fix 4f2c1ab');
  caption(28.1, 'The failing tests are green again, and nobody touched a keyboard', 'good');

  const addressWriters: {
    drama?: ('lint' | 'tests')[];
    file: string;
    fix: string;
    from: number;
    number: number;
    sha: string;
    to: number;
  }[] = [
    {
      file: 'packages/units/src/quantity.mts',
      fix: 'Keeping one more decimal place fixes the rounding',
      from: 23.8,
      number: 16,
      sha: 'c3d8e11',
      to: 29.6,
    },
    {
      drama: ['tests'],
      file: 'packages/pantry/src/stock-level.mts',
      fix: 'Adding the missing case for zero stock',
      from: 24.8,
      number: 17,
      sha: 'e7a2b90',
      to: 30.2,
    },
    {
      drama: ['lint'],
      file: 'packages/pantry/src/reorder.mts',
      fix: 'Guarding against a case size of zero',
      from: 26.0,
      number: 18,
      sha: '5d1f0c4',
      to: 30.8,
    },
    {
      file: 'services/api/src/handlers.mts',
      fix: 'Returning an empty list instead of an error',
      from: 27.4,
      number: 19,
      sha: '0b9a7e3',
      to: 31.4,
    },
  ];
  for (const { drama, file, fix: line, from, number, sha, to } of addressWriters) {
    log.writer({
      description: `Address the self-review on #${number}`,
      dev: You,
      drama,
      file,
      files:
        number === 16
          ? [...Files.units, ...Files.cli]
          : number === 19
            ? [...Files.pantry, ...Files.api]
            : Files.pantry,
      fix: line,
      from,
      id: `writer-${number}`,
      pullRequest: number,
      read: `Reading what the review found on #${number}`,
      to,
      tokens: 1_300_000 + number * 23_000,
    });
    stage(
      from + 0.1,
      number,
      'address',
      'active',
      1,
      'agent',
      'fixing the self-review findings',
      'fixing 1 of 2',
    );
    stage(
      (from + to) / 2,
      number,
      'address',
      'active',
      3,
      'agent',
      'fixing the self-review findings',
      'fixing 2 of 2',
    );
    pushed(to - 0.2, number, sha, 'pr-writer');
    stage(to - 0.1, number, 'address', 'done', 4, 'agent', `findings fixed in ${sha}`);
  }
  caption(24.2, 'Agents are fixing what their own reviews found');

  guard(29.0, 'checkout-selection', 'deny', 'Bash', 'push to main refused', 'writer-16');
  log.say(29.05, 'writer-16', 'Push to main was refused: using the branch instead');
  caption(29.0, 'A safety rule stopped an agent from changing the main branch directly', 'bad');

  log.writer({
    description: 'Pin the >= boundary on #17',
    dev: You,
    file: 'packages/pantry/tests/stock-level.test.mts',
    files: ['packages/pantry/tests/reorder.test.mts', 'packages/pantry/tests/pantry.test.mts'],
    fix: 'Writing a spec that pins the alert at the threshold',
    from: 25.0,
    id: 'tests-17',
    pullRequest: 17,
    push: 'It fails on the old code and passes on the new',
    read: 'Reading the threshold fix to find what needs pinning',
    rules: 3,
    stay: true,
    to: 29.0,
    tokens: 1_100_000,
    type: 'test-writer',
  });

  const readyAt: [number, number][] = [
    [16, 30.3],
    [17, 31.0],
    [18, 31.4],
    [19, 31.8],
  ];
  for (const [number, beat] of readyAt) {
    pr(beat, number, { checks: 'pending', isDraft: false });
    stage(beat + 0.05, number, 'ci', 'active', 2, 'agent', 'CI running', 'waiting');
  }
  caption(31.0, 'The fixed changes go to the full test run, one after another');
  log.quick({
    description: 'Watch the test runs on #16 to #19',
    dev: You,
    files: ['.github/workflows/ci.yml'],
    from: 30.5,
    id: 'watch-ci',
    lines: [
      'Watching the full test run on four changes at once',
      'Nothing to do while they run: no one is waiting on me',
      'One of them just went red: handing it to a fixer',
    ],
    pullRequest: 16,
    states: ['watching', 'watching', 'reporting'],
    station: 'ci',
    to: 33.9,
    tokens: 400_000,
    tools: ['Bash', 'Bash', 'Bash'],
    type: 'pr-writer',
  });

  // 32-40: the teammate pushes a fix, the re-review approves, CI goes green row by row.
  stage(
    30.6,
    12,
    'address',
    'active',
    2,
    'teammate',
    'the teammate is fixing 3 findings',
    'fixing',
  );
  pushed(32.5, 12, '71d4e2a', Teammate);
  pr(32.55, 12, { checks: 'pending', unresolvedThreads: 0 });
  stage(32.6, 12, 'address', 'done', 4, 'teammate', 'teammate pushed fixes for 3 findings');
  caption(32.6, 'The teammate fixed the 3 bugs the agent found');
  unattended(32.9, "Saw the teammate's fix arrive: reviewing it again unasked");
  log.reviewer({
    description: 'Re-review #12 after the fix',
    dev: You,
    files: Files.pantry,
    finding: 'All 3 problems are gone, and the test is back on',
    from: 33.0,
    id: 'rereview-12',
    probe: 'Running the expiry window on the last day again',
    problems: 0,
    pullRequest: 12,
    read: "Reading the teammate's fix against the 3 findings",
    to: 36.0,
    tokens: 1_600_000,
    verdict: 'Approving',
  });
  stage(33.1, 12, 'review', 'active', 1, 'agent', 're-review of 71d4e2a', 'reading');
  stage(34.5, 12, 'review', 'active', 3, 'agent', 're-review, all 3 findings fixed', 'checking');
  log.quick({
    description: 'Rule slice for the #12 re-review',
    dev: You,
    files: Files.pantry,
    from: 33.4,
    id: 'rule-12b',
    lines: ['Checking the fix against the testing rules again', 'Clean this time: no skipped spec'],
    pullRequest: 12,
    states: ['reading', 'checking rules', 'reporting'],
    station: 'review',
    to: 35.6,
    tokens: 600_000,
    tools: ['Read', 'Grep', 'Read'],
    type: 'pr-rule-reviewer',
  });
  review(35.8, 12, You, 'APPROVE', []);
  pr(35.85, 12, { review: 'approved' });
  stage(35.9, 12, 'review', 'fixed', 4, 'agent', 're-review flipped to approve');
  caption(35.9, "The reviewer agent checked the teammate's fix and approved it", 'good');

  log.writer({
    description: 'Spec the empty-pantry case on #19',
    dev: You,
    file: 'services/api/tests/handlers.test.mts',
    files: ['services/api/tests/handlers.test.mts', 'packages/pantry/tests/shopping-list.test.mts'],
    fix: 'Writing a spec for the empty pantry',
    from: 31.2,
    id: 'tests-19',
    pullRequest: 19,
    push: 'It passes: an empty list, and no error',
    read: 'Reading the endpoint to find the case nobody tested',
    rules: 2,
    station: 'ci',
    stay: true,
    to: 35.0,
    tokens: 900_000,
    type: 'test-writer',
  });
  pushed(35.0, 19, 'f13b2c9', 'test-writer');
  log.reviewer({
    description: 'Check the new spec on #19',
    dev: You,
    files: [...Files.pantry, ...Files.api],
    finding: 'It does, and the list order is now stable',
    from: 35.4,
    id: 'recheck-19',
    probe: 'Checking that it really covers the empty pantry',
    problems: 0,
    pullRequest: 19,
    read: 'Reading the new spec on the shopping list',
    to: 39.4,
    tokens: 1_200_000,
    verdict: 'Nothing more to ask of this change',
  });
  log.quick({
    description: 'Land prep: confirm heads and checks',
    dev: You,
    files: ['.github/workflows/ci.yml', ...Files.units],
    from: 37.2,
    id: 'prep-land',
    lines: [
      'Confirming every change is approved and green',
      'Two edit the same function: they go one at a time',
      'Working out a safe order to ship them in',
    ],
    pullRequest: 16,
    states: ['reading', 'checking', 'ordering'],
    station: 'ci',
    to: 40.8,
    tokens: 500_000,
    type: 'pr-writer',
  });

  // One change fails the full test run after its fix, and the fleet repairs it before anyone looks.
  pr(33.4, 18, { checks: 'failing' }, '1 failing spec');
  stage(33.45, 18, 'ci', 'failed', 0, 'agent', 'CI red after the push');
  caption(33.5, 'The full test run failed on one change. An agent is already on it', 'bad');
  log.writer({
    description: 'Fix the red test run on #18',
    dev: You,
    drama: ['tests'],
    file: 'packages/pantry/tests/reorder.test.mts',
    files: Files.pantry,
    fix: 'A spec still expected the old rounding: updating it',
    from: 33.65,
    id: 'cifix-18',
    pullRequest: 18,
    push: 'Pushing the repair and watching the run again',
    read: 'The full test run went red: reading the failure',
    station: 'ci',
    stay: true,
    to: 36.9,
    tokens: 1_000_000,
  });
  pushed(36.5, 18, 'b85e3a6', 'pr-writer');
  pr(36.6, 18, { checks: 'pending' });

  const green: [number, number][] = [
    [16, 35.2],
    [17, 36.2],
    [12, 36.6],
    [18, 37.6],
    [19, 38.0],
  ];
  for (const [number, beat] of green) {
    pr(beat, number, { checks: 'passing' });
    stage(beat + 0.05, number, 'ci', 'done', 4, 'agent', 'CI green, queued to land');
  }
  caption(37.7, 'Repaired. The full test run passes, one change after another', 'good');
  emit(
    38.6,
    {
      by: 'autopilot',
      chosen: 'ship smallest and parents first',
      kind: 'decision',
      question: 'the land order',
    },
    'scenario',
  );
  caption(38.8, 'The agents work out a safe order to ship everything in');
  queue(38.9, [16, 11, 14, 15, 12, 17, 19, 18]);
  emit(
    39.2,
    {
      branch: 'main',
      detail: { pullRequests: [11, 12, 16, 17, 18, 19] },
      event: 'owned',
      kind: 'ledger',
      session: Session,
    },
    'ledger',
  );
  pr(40.3, 17, { conflict: 'packages/pantry/src/reorder.mts' });
  pr(40.35, 18, { conflict: 'packages/pantry/src/reorder.mts' });

  // 40-51: the land train.
  const skipRebase = (beat: number, number: number): void =>
    stage(beat, number, 'rebase', 'skipped', 0, 'agent', 'up to date with main');

  skipRebase(40.2, 16);
  merge(41.0, 16, 4);
  caption(41.0, 'Shipped. The merge train lands the changes one at a time, in order', 'good');
  skipRebase(41.4, 11);
  merge(42.2, 11, 6);
  skipRebase(42.6, 14);
  merge(43.4, 14, 9);
  pr(43.6, 15, { base: 'main', behindBase: 1 });
  pr(43.62, 14, { children: [] });
  log.quick({
    description: 'Retarget #15 to main and rebase',
    dev: You,
    files: Files.api,
    from: 43.65,
    id: 'writer-15',
    lines: ['Its parent shipped: moving this onto the main line'],
    pullRequest: 15,
    states: ['rebasing', 'pushing'],
    station: 'rebase',
    to: 44.2,
    tokens: 400_000,
    tools: ['Bash', 'Bash'],
    type: 'pr-writer',
  });
  stage(43.7, 15, 'rebase', 'active', 2, 'agent', 'parent merged, retargeted to main', 'rebasing');
  pushed(44.0, 15, '2ad7f40', 'pr-writer', true);
  pr(44.05, 15, { behindBase: 0 });
  stage(44.1, 15, 'rebase', 'done', 4, 'agent', 'rebased onto main (2ad7f40)');
  stage(44.15, 15, 'ci', 'done', 4, 'agent', 'CI green');
  caption(
    43.8,
    'A change built on another moved itself onto the main line when its parent shipped',
  );
  merge(44.8, 15, 10);

  pr(44.9, 19, { behindBase: 2 });
  unattended(44.92, 'Noticed #19 fell behind: bringing it up to date unasked');
  log.quick({
    description: 'Rebase #19, behind main by 2',
    dev: You,
    files: [...Files.pantry, ...Files.api],
    from: 44.95,
    id: 'writer-19b',
    lines: [
      'This change fell 2 behind the main line',
      'Replayed on top, pushed with the safe overwrite',
    ],
    pullRequest: 19,
    states: ['rebasing', 'pushing', 'waiting on CI'],
    station: 'rebase',
    then: [45.65, 'ci'],
    to: 45.95,
    tokens: 500_000,
    type: 'pr-writer',
  });
  stage(45.0, 19, 'rebase', 'active', 2, 'agent', 'behind by 2, automatic rebase', 'rebasing');
  pushed(45.6, 19, 'a90c3f7', 'pr-writer', true);
  pr(45.65, 19, { behindBase: 0, checks: 'pending' });
  stage(45.7, 19, 'rebase', 'done', 4, 'agent', 'rebased, pinned force push a90c3f7');

  skipRebase(45.1, 12);
  merge(45.7, 12, 7);
  skipRebase(45.9, 17);
  merge(46.5, 17, 1);

  stage(46.7, 18, 'rebase', 'failed', 0, 'agent', 'conflict in reorder.mts after #17 merged');
  caption(46.7, 'Two changes touched the same code, so an agent is untangling them', 'warn');
  log.quick({
    description: 'Rebase #18 onto main after #17',
    dev: You,
    files: Files.pantry,
    from: 46.9,
    id: 'writer-18b',
    lines: [
      'Another change landed in the same function first',
      'Replaying this change on top of it',
    ],
    pullRequest: 18,
    states: ['rebasing', 'waiting on the resolver', 'pushing'],
    station: 'rebase',
    to: 48.4,
    tokens: 800_000,
    type: 'pr-writer',
  });
  log.quick({
    description: 'Settle reorderQuantityOf in reorder.mts',
    dev: You,
    files: ['packages/pantry/src/reorder.mts'],
    from: 47.0,
    gate: {
      at: 47.1,
      every: 0.28,
      file: 'packages/pantry/src/reorder.mts',
      rules: [Rules.changeScope, Rules.signatures],
    },
    id: 'resolver-18',
    lines: [
      'Both changes rewrote the same function',
      'Keeping the threshold fix and the round-up together',
      'Untangled: both behaviours survive',
    ],
    pullRequest: 18,
    states: ['reading', 'reading rules', 'untangling'],
    station: 'rebase',
    to: 48.15,
    tokens: 600_000,
    tools: ['Read', 'Edit', 'Read'],
    type: 'conflict-resolver',
  });
  stage(
    47.15,
    18,
    'rebase',
    'active',
    2,
    'agent',
    'resolver settling reorderQuantityOf',
    'resolving',
  );
  guard(47.5, 'pr-claim-gate', 'deny', 'Bash', 'unpinned force push refused', 'writer-18b');
  log.say(47.55, 'writer-18b', 'Unsafe overwrite refused: pinning the exact commit');
  caption(47.6, 'A safety rule refused an unsafe overwrite of shared history', 'bad');
  pr(47.0, 19, { checks: 'passing' });
  stage(47.05, 19, 'ci', 'done', 4, 'agent', 'CI green after the rebase');
  merge(48.0, 19, 3);
  pushed(48.2, 18, 'd2e64b8', 'pr-writer', true);
  pr(48.25, 18, { checks: 'pending', conflict: '' });
  stage(48.3, 18, 'rebase', 'fixed', 4, 'agent', 'rebased; resolver settled reorder.mts');
  caption(48.6, 'Untangled. Both changes survive, and the tests run once more', 'good');
  pr(49.4, 18, { checks: 'passing' });
  stage(49.45, 18, 'ci', 'done', 4, 'agent', 'CI green on d2e64b8');
  merge(50.2, 18, 2);
  caption(
    50.3,
    'Eight changes shipped from one sentence. One is left for people, on purpose',
    'good',
  );

  // 51-55: the summary.
  emit(
    51.0,
    { kind: 'session.state', name: 'autopilot', session: Session, state: 'done' },
    'sessions',
  );
  [11, 12, 16, 17, 18, 19].forEach((number, index) =>
    emit(
      51.6 + index * 0.55,
      {
        branch: log.head(number),
        detail: { pullRequest: number },
        event: 'released',
        kind: 'ledger',
        session: Session,
      },
      'ledger',
    ),
  );
  emit(55.0, { kind: 'run.finished' }, 'scenario');

  log.finish(output, 55);
};
