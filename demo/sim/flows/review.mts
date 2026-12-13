import type { CaptionTone, ReviewComment, Severity } from '../../mission-control/src/events.ts';
import type { FindingSeed } from '../catalogue.mts';
import type { CommentSeed, ReviewPlan } from '../scenario.mts';
import type { Handle, Process } from '../scheduler.mts';
import type { Origin, PrState, Sim } from '../state.mts';
import type { DeveloperId } from '../types.mts';

import { GenericFindings, LensNames } from '../catalogue.mts';
import { until, wait } from '../scheduler.mts';

import { agent, counted, progress, say } from './common.mts';

interface Worker {
  key: string;
  label: string;
  topics: Readonly<Record<string, number>>;
  type: 'pr-lens-reviewer' | 'pr-rule-reviewer';
}

interface Raw {
  comment: CommentSeed | null;
  refutable: boolean;
  seed: FindingSeed;
  worker: number;
}

const VerdictText: Record<ReviewPlan['verdict'], string> = {
  APPROVE: 'approved',
  COMMENT: 'commented',
  REQUEST_CHANGES: 'changes requested',
};

const LensTopics = {
  correctness: { TypeScript: 3 },
  'error handling': { 'Error Handling': 4 },
  naming: { 'Code Organization': 2, Style: 3 },
} as const satisfies Record<(typeof LensNames)[number], Readonly<Record<string, number>>>;

/**
 * Defines the two slices the rule corpus splits into for a review, each the whole of its topics.
 */
const RuleSlices = [
  { 'Code Organization': 12, TypeScript: 26 },
  { Commenting: 19, 'Error Handling': 4, Style: 10 },
] as const satisfies readonly Readonly<Record<string, number>>[];

const ToneOfVerdict = {
  APPROVE: 'good',
  COMMENT: 'info',
  REQUEST_CHANGES: 'warn',
} as const satisfies Record<ReviewPlan['verdict'], CaptionTone>;

const declineOf = (sim: Sim, severity: Severity): CommentSeed['reply'] => {
  switch (severity) {
    case 'high':
    case 'medium':
      return null;
    case 'low':
      return sim.rng.chance(0.35)
        ? {
            body:
              'Leaving this one: the rest of the module reads the same way, and changing it ' +
              'here alone would make it the odd one out.',
            outcome: 'declined',
          }
        : null;
  }
};

/**
 * Returns the files of a pull request a finding can be about: the specs for one the test reviewer
 * raises, and the source for any other, or every file where there are none of those.
 */
const filesFor = ({ files }: PrState, seed: FindingSeed): readonly string[] => {
  const isOfSpecs = GenericFindings.tests.includes(seed);
  const fitting = files.filter(file => file.includes('/tests/') === isOfSpecs);
  return fitting.length === 0 ? files : fitting;
};

const genericComment = (sim: Sim, pr: PrState, seed: FindingSeed): CommentSeed => {
  const files = filesFor(pr, seed);
  const file = files[sim.rng.int(0, Math.max(0, files.length - 1))] ?? 'src/index.mts';
  const reply = declineOf(sim, seed.severity);
  return {
    body: seed.body,
    file,
    line: sim.rng.int(6, 80),
    reply,
    severity: seed.severity,
    title: seed.title,
  };
};

const CountWords = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];

const listOf = (items: readonly string[]): string =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1) ?? ''}`;

const ClosingOfVerdict = {
  APPROVE: (): string => 'None of it blocks the merge.',
  COMMENT: (comments: readonly CommentSeed[]): string => {
    const blocking = comments.find(comment => comment.severity === 'high');
    return blocking === undefined
      ? 'None of it blocks the merge; each one is fixed or answered in its thread.'
      : `The ${blocking.title} should be fixed before a teammate reads it; the rest is tidying.`;
  },
  REQUEST_CHANGES: (): string => 'It can merge once those are fixed and CI is green again.',
} as const satisfies Record<ReviewPlan['verdict'], (comments: readonly CommentSeed[]) => string>;

/**
 * Returns the review's body as GitHub shows it: the plan's lead, then what the inline comments
 * say and whether they block the merge, unless the lead already runs to two sentences.
 */
const summaryOf = (plan: ReviewPlan): string => {
  if (plan.summary.split(/(?<=[.!?])\s+/).length >= 2) {
    return plan.summary;
  }
  if (plan.comments.length === 0) {
    return `${plan.summary} No inline comments: it does what the issue asks, and specs pin it.`;
  }
  return [
    plan.summary,
    `${CountWords[plan.comments.length] ?? String(plan.comments.length)} inline ${
      plan.comments.length === 1 ? 'comment' : 'comments'
    }: ${listOf(plan.comments.map(comment => comment.title))}.`,
    ClosingOfVerdict[plan.verdict](plan.comments),
  ].join(' ');
};

const seedOfComment = (comment: CommentSeed): FindingSeed => ({
  body: comment.body,
  severity: comment.severity,
  title: comment.title,
});

/**
 * Plans the review a developer gives a pull request now: the scenario's planned one, an approval
 * on a re-review, or one drawn from the generic findings.
 */
const planOf = (sim: Sim, reviewer: DeveloperId, pr: PrState): ReviewPlan => {
  const self = reviewer === pr.author;
  if (!self && pr.reviewedHeads.has(reviewer)) {
    return {
      comments: [],
      summary: 'Every comment is answered and the fix is in. Approving.',
      verdict: 'APPROVE',
    };
  }
  if (!self && pr.firstReview !== null) {
    const plan = pr.firstReview;
    pr.firstReview = null;
    return plan;
  }
  const raised = new Set(pr.threads.map(({ title }) => title));
  const pool = sim.rng
    .shuffled(Object.values(GenericFindings).flat())
    .filter(({ title }) => !raised.has(title));
  if (self) {
    const count = sim.rng.int(2, 3);
    return {
      comments: pool.slice(0, count).map(seed => genericComment(sim, pr, seed)),
      summary: 'A self-review before anyone else reads it.',
      verdict: 'COMMENT',
    };
  }
  if (sim.rng.chance(0.25)) {
    const serious = pool.find(seed => seed.severity !== 'low');
    return {
      comments: serious === undefined ? [] : [{ ...genericComment(sim, pr, serious), reply: null }],
      summary: 'One thing to fix before this goes in.',
      verdict: 'REQUEST_CHANGES',
    };
  }
  const nit = pool.find(seed => seed.severity === 'low');
  return {
    comments: nit === undefined || sim.rng.chance(0.4) ? [] : [genericComment(sim, pr, nit)],
    summary: 'Reads well, and the specs pin the behaviour. Approving.',
    verdict: 'APPROVE',
  };
};

const sumOf = (topics: Readonly<Record<string, number>>): number =>
  Object.values(topics).reduce((sum, count) => sum + count, 0);

/**
 * Returns a review's fan-out: the three lenses, the two rule slices and the test reviewer.
 */
const workersOf = (): Worker[] => [
  ...LensNames.map(
    (lens): Worker => ({
      key: lens,
      label: `lens: ${lens}`,
      topics: LensTopics[lens],
      type: 'pr-lens-reviewer',
    }),
  ),
  ...RuleSlices.map(
    (topics, index): Worker => ({
      key: 'rules',
      label: `rules ${String.fromCharCode(65 + index)} · ${String(sumOf(topics))} rules`,
      topics,
      type: 'pr-rule-reviewer',
    }),
  ),
  { key: 'tests', label: 'tests', topics: { Testing: 7 }, type: 'pr-rule-reviewer' },
];

const workerFor = (workers: readonly Worker[], comment: CommentSeed, index: number): number => {
  const text = comment.body.toLowerCase();
  const wanted =
    text.includes('spec') || text.includes('test')
      ? 'tests'
      : index % 2 === 0
        ? 'correctness'
        : 'rules';
  const found = workers.findIndex(worker => worker.key === wanted);
  return found >= 0 ? found : index % workers.length;
};

/**
 * Defines how many steps a review is told in: read, fan out, challenge, merge, write and post.
 */
const ReviewSteps = 6;

/**
 * Reviews pull requests: one pr-reviewer per pull request, all at once, under one skill node.
 */
export function* reviewPrs(
  sim: Sim,
  developer: DeveloperId,
  numbers: readonly number[],
  refute: boolean,
  origin: Origin,
): Process {
  const prs = numbers.map(number => sim.pr(number));
  const self = prs.every(pr => pr.author === developer);
  const skill = self ? 'pr-self-reviewing' : 'pr-reviewing';
  const skillNode = sim.startNode({
    developer,
    kind: 'skill',
    label: prs.map(pr => `#${String(pr.number)}`).join(', ') + (refute ? ' · refute findings' : ''),
    name: skill,
    parent: origin.under ?? sim.developer(developer).root,
  });
  sim.nodeState(skillNode, 'running');
  const handles: Handle[] = prs.map((pr, index) =>
    sim.spawn(reviewOne(sim, developer, pr, skillNode, skill, refute, index * 0.8)),
  );
  yield until(() => handles.every(handle => handle.done));
  sim.endNode(skillNode, 'done', `${counted(prs.length, 'review')} posted`);
}

function* reviewOne(
  sim: Sim,
  developer: DeveloperId,
  pr: PrState,
  parent: string,
  skill: string,
  refute: boolean,
  delay: number,
): Process {
  yield wait(delay);
  pr.reviewing.add(developer);
  const self = developer === pr.author;
  const refuting = refute || self;
  sim.prStage(
    pr,
    'review',
    'active',
    self ? 'Reviewing its own work' : `${sim.nameOf(developer)} reviews`,
  );
  const plan = planOf(sim, developer, pr);
  yield* agent(
    sim,
    {
      description: `Review #${String(pr.number)}: ${pr.short}`,
      developer,
      issue: pr.issue,
      label: `#${String(pr.number)} ${pr.short}`,
      model: 'opus',
      parent,
      pr: pr.number,
      skill,
      station: 'review',
      type: 'pr-reviewer',
    },
    function* body(reviewer) {
      const workers = workersOf();
      const ruleCount = workers.reduce((sum, worker) => sum + sumOf(worker.topics), 0);
      say(
        sim,
        reviewer,
        `Reading the diff of #${String(pr.number)}: ${String(pr.files.length)} files`,
      );
      sim.nodeStep(
        reviewer,
        'review',
        `prepare: diff of ${String(pr.files.length)} files · ${String(ruleCount)} rules · ${String(
          workers.length,
        )} reviewers`,
      );
      progress(sim, reviewer, 'reading the diff', 1, ReviewSteps);
      sim.nodeRules(reviewer, 'Workflow', 2);
      yield wait(sim.rng.around(sim.pace.reviewStage));

      const kept: Raw[] = plan.comments.map((comment, index) => ({
        comment,
        refutable: false,
        seed: seedOfComment(comment),
        worker: workerFor(workers, comment, index),
      }));
      const duplicates = Math.min(kept.length, sim.rng.int(1, 2));
      const raws: Raw[] = [
        ...kept,
        ...kept
          .slice(0, duplicates)
          .map(original => ({ ...original, worker: (original.worker + 1) % workers.length })),
        ...(refuting
          ? [
              {
                comment: null,
                refutable: true,
                seed: sim.rng.pick(
                  Object.values(GenericFindings)
                    .flat()
                    .filter(seed => seed.severity !== 'low'),
                ),
                worker: sim.rng.int(0, workers.length - 1),
              },
            ]
          : []),
      ];

      sim.nodeStep(
        reviewer,
        'review',
        `fan out: ${String(workers.length)} reviewers at once`,
        'running',
      );
      progress(sim, reviewer, 'reviewers at work', 2, ReviewSteps);
      const handles: Handle[] = workers.map((worker, index) =>
        sim.spawn(
          agent(
            sim,
            {
              description: `${worker.label} on #${String(pr.number)}`,
              developer,
              issue: pr.issue,
              label: worker.label,
              model: 'sonnet',
              parent: reviewer,
              pr: pr.number,
              skill,
              station: 'review',
              type: worker.type,
            },
            function* work(id) {
              for (const [topic, count] of Object.entries(worker.topics)) {
                sim.nodeRules(id, topic, count);
              }
              const mine = raws.filter(raw => raw.worker === index);
              const span = sim.rng.around(sim.pace.reviewWorker);
              const slice = span / (mine.length + 1);
              for (const [done, raw] of mine.entries()) {
                progress(sim, id, 'reading the diff', done + 1, mine.length + 2);
                yield wait(slice);
                sim.nodeStep(id, 'review', `found (${raw.seed.severity}): ${raw.seed.title}`);
              }
              progress(sim, id, 'reading the diff', mine.length + 1, mine.length + 2);
              yield wait(slice);
              progress(sim, id, 'reported', mine.length + 2, mine.length + 2);
              return `${String(mine.length)} found`;
            },
          ),
        ),
      );
      yield until(() => handles.every(handle => handle.done));

      let refuted = 0;
      if (refuting) {
        const serious = raws
          .filter((raw, index) => raws.findIndex(other => other.seed === raw.seed) === index)
          .filter(raw => raw.seed.severity !== 'low');
        sim.nodeStep(
          reviewer,
          'review',
          `challenge: ${counted(serious.length, 'serious finding')}, one refuter each`,
          'running',
        );
        progress(sim, reviewer, 'challenging the findings', 3, ReviewSteps);
        const verdicts: boolean[] = [];
        const refuters: Handle[] = serious.map((raw, index) =>
          sim.spawn(
            agent(
              sim,
              {
                description: `Refute: ${raw.seed.title}`,
                developer,
                issue: pr.issue,
                label: `refute: ${raw.seed.title}`,
                model: 'sonnet',
                parent: reviewer,
                pr: pr.number,
                skill,
                station: 'review',
                type: 'pr-finding-refuter',
              },
              function* challenge(id) {
                sim.nodeRules(id, 'TypeScript', 1);
                progress(sim, id, 'looking for an input that breaks it', 1, 2);
                yield wait(sim.rng.around(sim.pace.reviewWorker * 0.4));
                verdicts[index] = raw.refutable;
                progress(sim, id, 'verdict in', 2, 2);
                sim.nodeStep(
                  id,
                  'review',
                  raw.refutable
                    ? 'refuted: no input reaches it'
                    : 'confirmed: a failing input exists',
                );
                return raw.refutable ? 'refuted' : 'confirmed';
              },
            ),
          ),
        );
        yield until(() => refuters.every(handle => handle.done));
        refuted = verdicts.filter(Boolean).length;
      }

      sim.nodeStep(
        reviewer,
        'review',
        `merged ${counted(raws.length, 'finding')} → ${String(kept.length)} kept ` +
          `(${counted(duplicates, 'duplicate')}, ${String(refuted)} refuted)`,
      );
      progress(sim, reviewer, 'merging the findings', 4, ReviewSteps);
      yield wait(sim.rng.around(sim.pace.reviewStage));
      sim.nodeStep(
        reviewer,
        'review',
        `compose: ${VerdictText[plan.verdict]}, ${counted(kept.length, 'inline comment')}`,
      );
      progress(sim, reviewer, 'writing the review', 5, ReviewSteps);
      yield wait(sim.rng.around(sim.pace.reviewStage));
      post(sim, developer, pr, plan, 'agent');
      progress(sim, reviewer, 'review posted', ReviewSteps, ReviewSteps);
      sim.nodeStep(
        reviewer,
        'review',
        `posted on #${String(pr.number)}: ${VerdictText[plan.verdict]}`,
      );
      return `${VerdictText[plan.verdict]} · ${counted(kept.length, 'comment')}`;
    },
  );
  pr.reviewing.delete(developer);
  if (self) {
    pr.selfReviewed = true;
  }
}

/**
 * Posts a review: its threads, the review event, and the pull request's new review state. The
 * screen holds on it for a moment before anything else moves the pull request.
 */
export const post = (
  sim: Sim,
  reviewer: DeveloperId,
  pr: PrState,
  plan: ReviewPlan,
  kind: 'agent' | 'teammate',
): void => {
  const comments: ReviewComment[] = plan.comments.map(comment => {
    const thread = sim.addThread(pr, reviewer, comment);
    return {
      body: thread.body,
      excerpt: thread.excerpt,
      file: thread.file,
      id: thread.id,
      line: thread.line,
      severity: thread.severity,
    };
  });
  switch (plan.verdict) {
    case 'APPROVE':
      pr.approvedBy.add(reviewer);
      pr.changesBy.delete(reviewer);
      break;
    case 'COMMENT':
      pr.commented = true;
      break;
    case 'REQUEST_CHANGES':
      pr.changesBy.add(reviewer);
      pr.approvedBy.delete(reviewer);
      break;
  }
  pr.reviewedHeads.set(reviewer, pr.head);
  sim.emit('github', {
    comments,
    findings: plan.comments.map(comment => ({
      severity: comment.severity as Severity,
      text: seedOfComment(comment).title,
    })),
    kind: 'review.posted',
    pullRequest: pr.number,
    reviewer,
    reviewerKind: kind,
    summary: summaryOf(plan),
    verdict: plan.verdict,
  });
  pr.holdUntil = sim.now + sim.pace.postHold;
  sim.prStage(pr, 'review', 'done', `${sim.nameOf(reviewer)}: ${VerdictText[plan.verdict]}`, kind);
  const who =
    reviewer === pr.author
      ? `${sim.nameOf(reviewer)}'s agent reviewed its own`
      : `${sim.nameOf(reviewer)} reviewed`;
  sim.caption(
    `${who} #${String(pr.number)}: ${VerdictText[plan.verdict]}${
      comments.length > 0 ? `, ${String(comments.length)} comments` : ''
    }`,
    ToneOfVerdict[plan.verdict],
    reviewer,
  );
  sim.emitPr(pr);
  if (reviewer === pr.author) {
    sim.reach('selfReviewPosted', `review posted on #${String(pr.number)}`, pr.number);
  }
};
