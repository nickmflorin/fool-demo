import type { RunEvent, Stage } from './events.ts';
import type { BoardState } from './state.ts';
import type { TreeNode } from './tree.ts';

import { isPeerReview, numberOf } from './agents-view/links.ts';
import { planIn } from './entry/conversation.ts';
import { lookup } from './lookup.ts';
import { isBuilder, stageOf } from './skills.ts';

type EventOf<Kind extends RunEvent['kind']> = Extract<RunEvent, { kind: Kind }>;

/**
 * Defines the pull request stage each skill works on, and its words while it does. A live session
 * reports its skills, and no stage but the opening and CI.
 */
const SkillWork = new Map<string, { operation: Stage; text: string }>([
  ['pr-addressing', { operation: 'address', text: 'Answering the review' }],
  ['pr-landing', { operation: 'land', text: 'Waiting to merge' }],
  ['pr-merging', { operation: 'land', text: 'Waiting to merge' }],
  ['pr-peer-reviewing', { operation: 'review', text: 'A teammate reviews' }],
  ['pr-rebasing', { operation: 'rebase', text: 'Moving onto the newest main' }],
  ['pr-reviewing', { operation: 'review', text: 'A teammate reviews' }],
  ['pr-self-reviewing', { operation: 'review', text: 'Reviewing its own work' }],
]);

/**
 * Defines how a stage stands once its skill has ended: answered comments and a finished rebase are
 * done, and a review or a merge is told by its own event, so one that ended without it did not
 * happen.
 */
const EndedAs = {
  address: 'done',
  ci: 'done',
  land: 'skipped',
  open: 'done',
  rebase: 'done',
  review: 'skipped',
} as const satisfies Record<Stage, EventOf<'pr.stage'>['status']>;

/**
 * Defines how far along a stage reads: half way while it goes on, as its skill tells no more.
 */
const StageProgress = {
  active: 0.5,
  done: 1,
  failed: 1,
  fixed: 1,
  skipped: 1,
} as const satisfies Record<EventOf<'pr.stage'>['status'], number>;

const VerdictStatus = {
  APPROVE: 'fixed',
  COMMENT: 'done',
  REQUEST_CHANGES: 'failed',
} as const satisfies Record<EventOf<'review.posted'>['verdict'], EventOf<'pr.stage'>['status']>;

const isPlanning = ({ name }: TreeNode): boolean => {
  switch (stageOf(name)) {
    case 'docs-writing-plan':
    case 'issue-planning':
      return true;
    case 'implementation':
    case 'pr-addressing':
    case 'pr-fixing-ci':
    case 'pr-merging':
    case 'pr-rebasing':
    case 'pr-reviewing':
    case 'pr-self-reviewing':
    case 'pr-watching-ci':
    case undefined:
      return false;
  }
};

interface Plan {
  isEnded: boolean;
  issue: number;
}

/**
 * Lists the plans a developer's session worked on, oldest first, each with the issue it is for. A
 * plan on a draft pull request is for the issue that pull request closes.
 */
const plansOf = (
  { pullRequests, tree }: Pick<BoardState, 'pullRequests' | 'tree'>,
  login: string,
): Plan[] =>
  Object.values(tree.nodes)
    .filter(node => node.developer === login && isPlanning(node))
    .sort((a, b) => a.startedLog - b.startedLog)
    .flatMap(node => {
      const number = numberOf(node);
      return number === null
        ? []
        : [{ isEnded: node.ended !== null, issue: lookup(pullRequests, number)?.issue ?? number }];
    });

/**
 * Finds the last plan a developer's session worked on.
 */
export const planOf = (
  { pullRequests, tree }: Pick<BoardState, 'pullRequests' | 'tree'>,
  login: string,
): null | Plan => plansOf({ pullRequests, tree }, login).at(-1) ?? null;

/**
 * Returns the issue a developer was on at a moment: the one last planned, built or worked on as
 * their own pull request by then. A review of a colleague's is no work on it.
 */
export const issueAt = (
  { agents, pullRequests, tree }: Pick<BoardState, 'agents' | 'pullRequests' | 'tree'>,
  login: string,
  display = Number.POSITIVE_INFINITY,
): null | number => {
  const issueOf = (number: null | number): null | number =>
    number === null ? null : (lookup(pullRequests, number)?.issue ?? null);
  return (
    [
      ...Object.values(tree.nodes)
        .filter(node => node.developer === login && SkillWork.has(node.name) && !isPeerReview(node))
        .map(node => ({ at: node.started, issue: issueOf(numberOf(node)) })),
      ...Object.values(tree.nodes)
        .filter(node => node.developer === login && isPlanning(node))
        .map(node => ({ at: node.started, issue: issueOf(numberOf(node)) ?? numberOf(node) })),
      ...agents
        .filter(({ developer, type }) => developer === login && isBuilder(type))
        .map(agent => ({
          at: agent.launchedDisplay,
          issue: agent.issue ?? issueOf(agent.pullRequest),
        })),
    ]
      .filter(({ at, issue }) => issue !== null && at <= display)
      .sort((a, b) => a.at - b.at)
      .at(-1)?.issue ?? null
  );
};

/**
 * Returns the pull request a session is rebasing by hand, or null for any other call. A live
 * session can rebase with plain git and no skill, so its own words for the command say it, and it
 * counts only where the developer has one pull request open that it can be.
 */
export const rebasedIn = (
  { pullRequests }: Pick<BoardState, 'pullRequests'>,
  event: RunEvent,
): null | number => {
  if (event.kind !== 'chat.tool' || !/^rebase\b.*\bonto\b.*\b(?:base|main)\b/i.test(event.detail)) {
    return null;
  }
  const open = Object.values(pullRequests).filter(
    ({ author, merged }) => author === event.developer && !merged,
  );
  return open.length === 1 ? (open.at(0)?.number ?? null) : null;
};

/**
 * Returns the one issue a developer's session has planned, or null where it has planned several, as
 * then nothing says which of them an agent is on.
 */
const onlyIssueOf = (state: BoardState, login: string): null | number => {
  const issues = new Set(plansOf(state, login).map(({ issue }) => issue));
  return issues.size === 1 ? ([...issues].at(0) ?? null) : null;
};

/**
 * Returns a comment without the badges and the severity it opens on, which the panels draw.
 */
const plainComment = (body: string): string =>
  body
    .replace(/^(?:\s*\[[^\]\n]*\])+\s*/, '')
    .replace(/^\s*\p{Extended_Pictographic}\uFE0F?\s*/u, '')
    .replace(/^(?:fix|important|nit|pre_existing):\s+/i, '');

const hasOpened = ({ story }: BoardState, pullRequest: number): boolean =>
  story.lanes.some(({ flows }) =>
    flows.some(
      flow => flow.pullRequest === pullRequest && flow.steps.some(({ key }) => key === 'open'),
    ),
  );

const isScratch = (file: string): boolean => file.startsWith('/');

/**
 * Returns the CI run a live run tells only as a check on a pull request. Its jobs stay unknown.
 */
const ciRunOf = (
  { activity, pullRequests, tree }: BoardState,
  { at, seq }: Pick<RunEvent, 'at' | 'seq'>,
  pullRequest: number,
  state: 'failed' | 'passed' | 'started',
): RunEvent => {
  const runs = activity.ciRuns.filter(run => run.pullRequest === pullRequest);
  const attempt = { failed: runs.length, passed: runs.length, started: runs.length + 1 }[state];
  return {
    at,
    attempt,
    jobs: [],
    kind: 'ci.run',
    pullRequest,
    runId: `live-${pullRequest}-${attempt}`,
    seq,
    sha:
      lookup(
        activity.guardrails.trails,
        lookup(tree.roots, lookup(pullRequests, pullRequest)?.author ?? '') ?? '',
      )?.sha ?? '',
    source: 'github',
    state,
    workspaces: [],
  };
};

/**
 * Completes one event of a live run with what its session does not say: the issue an agent builds,
 * and the stage a pull request is at while a skill works on it. It leaves out what is no part of
 * the work, such as a scratch file outside the checkout or a review of a pull request closed before
 * the run.
 */
export const completed = (state: BoardState, event: RunEvent): readonly RunEvent[] => {
  if (state.run?.scenario !== 'live') {
    return [event];
  }

  const stage = (
    pullRequest: number,
    operation: Stage,
    status: EventOf<'pr.stage'>['status'],
    text: string,
  ): EventOf<'pr.stage'> & RunEvent => ({
    actor: 'agent',
    at: event.at,
    kind: 'pr.stage',
    operation,
    progress: StageProgress[status],
    pullRequest,
    queuePosition: null,
    seq: event.seq,
    source: 'sessions',
    status,
    step: operation,
    text,
    writer: null,
  });

  const isOpen = (pullRequest: null | number): pullRequest is number =>
    pullRequest !== null && lookup(state.pullRequests, pullRequest)?.merged === false;

  switch (event.kind) {
    case 'agent.activity':
    case 'agent.finished':
    case 'agent.moved':
    case 'agent.progress':
    case 'agent.said':
    case 'caption':
    case 'chat.answered':
    case 'chat.plan':
    case 'chat.prompt':
    case 'chat.question':
    case 'chat.turn':
    case 'ci.job':
    case 'ci.run':
    case 'ci.step':
    case 'code.written':
    case 'decision':
    case 'developer.joined':
    case 'developer.left':
    case 'finding.dismissed':
    case 'finding.fixed':
    case 'finding.raised':
    case 'fix.applied':
    case 'gate.advised':
    case 'gate.held':
    case 'gate.released':
    case 'guard':
    case 'human.input':
    case 'issue.state':
    case 'ledger':
    case 'metrics':
    case 'node.rules':
    case 'node.state':
    case 'node.step':
    case 'owed.changed':
    case 'prose.deferred':
    case 'rule.read':
    case 'run.finished':
    case 'run.paused':
    case 'run.started':
    case 'session.state':
    case 'stop.run':
    case 'thread.replied':
    case 'unattended':
      return [event];
    case 'agent.launched':
      return event.issue !== null || event.developer === undefined || !isBuilder(event.agentType)
        ? [event]
        : [{ ...event, issue: onlyIssueOf(state, event.developer) }];
    case 'chat.message': {
      const shown = lookup(state.activity.guardrails.plans, event.developer);
      const found = planIn(event.text, shown === undefined ? [] : [{ ...shown, kind: 'plan' }]);
      return found === null
        ? [event]
        : [
            event,
            {
              at: event.at,
              developer: event.developer,
              id: found.plan.id,
              issue: found.plan.issue,
              kind: 'chat.plan',
              lines: [...found.plan.lines],
              revision: found.plan.revision,
              seq: event.seq,
              source: 'sessions',
            },
          ];
    }
    case 'check.run': {
      switch (event.state) {
        case 'failed':
          // The stage that follows says what failed, so the run ends there.
          return [event];
        case 'passed':
        case 'started':
          return event.check !== 'ci' || event.pullRequest === null
            ? [event]
            : [event, ciRunOf(state, event, event.pullRequest, event.state)];
      }
    }
    case 'commit.run':
      return [{ ...event, files: event.files.filter(file => !isScratch(file)) }];
    case 'judge.run':
      return isScratch(event.file) ? [] : [event];
    case 'node.ended': {
      const node = lookup(state.tree.nodes, event.id);
      const work = node === undefined ? undefined : SkillWork.get(node.name);
      const pullRequest = node === undefined ? null : numberOf(node);
      if (work === undefined || !isOpen(pullRequest)) {
        return [event];
      }
      // A second skill can take the same stage up before the first is told as over.
      const isTakenUp = Object.values(state.tree.nodes).some(
        other =>
          other.id !== event.id &&
          other.ended === null &&
          SkillWork.get(other.name)?.operation === work.operation &&
          numberOf(other) === pullRequest,
      );
      switch (lookup(state.pullRequests, pullRequest)?.stages[work.operation]?.status) {
        case 'active':
          return isTakenUp
            ? [event]
            : [event, stage(pullRequest, work.operation, EndedAs[work.operation], '')];
        case 'done':
        case 'failed':
        case 'fixed':
        case 'skipped':
        case undefined:
          return [event];
      }
    }
    case 'chat.tool': {
      const pullRequest = rebasedIn(state, event);
      if (pullRequest === null) {
        return [event];
      }
      switch (event.state) {
        case 'done':
        case undefined:
          return [event, stage(pullRequest, 'rebase', 'done', '')];
        case 'failed':
        case 'held':
          return [event];
        case 'running':
          return [event, stage(pullRequest, 'rebase', 'active', 'Moving onto the newest main')];
      }
    }
    case 'node.started': {
      const under = event.parent === null ? undefined : lookup(state.tree.nodes, event.parent);
      const closes = under === undefined ? null : numberOf(under);
      const builds = numberOf({ label: event.label ?? null, name: event.name });
      // A session can start its next issue while a review is open, which is no part of that review.
      if (
        under !== undefined &&
        isBuilder(event.name) &&
        SkillWork.has(under.name) &&
        builds !== null &&
        builds !== closes &&
        builds !== (closes === null ? null : lookup(state.pullRequests, closes)?.issue)
      ) {
        return [{ ...event, depth: under.depth, parent: under.parent }];
      }
      const work = SkillWork.get(event.name);
      const pullRequest = numberOf({ label: event.label ?? null, name: event.name });
      return work === undefined || !isOpen(pullRequest)
        ? [event]
        : [event, stage(pullRequest, work.operation, 'active', work.text)];
    }
    case 'pr.stage':
      // A push to an open pull request is told as its opening again.
      if (event.operation === 'open' && hasOpened(state, event.pullRequest)) {
        return [];
      }
      return event.operation === 'ci' && event.status === 'failed'
        ? [event, ciRunOf(state, event, event.pullRequest, 'failed')]
        : [event];
    case 'pr.state': {
      // A skill can name its pull request before the board has read it.
      const begun =
        lookup(state.pullRequests, event.pullRequest) === undefined
          ? Object.values(state.tree.nodes).flatMap(node => {
              const work = SkillWork.get(node.name);
              return work === undefined ||
                node.ended !== null ||
                numberOf(node) !== event.pullRequest
                ? []
                : [stage(event.pullRequest, work.operation, 'active', work.text)];
            })
          : [];
      return begun.length === 0
        ? [event]
        : [
            event,
            stage(event.pullRequest, 'open', 'done', `Opened #${event.pullRequest}`),
            ...begun,
          ];
    }
    case 'review.posted':
      return lookup(state.pullRequests, event.pullRequest) === undefined
        ? []
        : [
            stage(event.pullRequest, 'review', VerdictStatus[event.verdict], ''),
            {
              ...event,
              comments: event.comments?.map(comment => ({
                ...comment,
                body: plainComment(comment.body),
                excerpt: comment.excerpt.filter(line => line.trim() !== ''),
              })),
              // Posted without one, a live review has an empty summary.
              summary: event.summary === '' ? undefined : event.summary,
            },
          ];
  }
};
