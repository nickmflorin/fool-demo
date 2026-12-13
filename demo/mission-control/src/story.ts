import type { RunEvent, Stage, StageStatus } from './events.ts';

import { plural, singularCounts } from './words.ts';

/**
 * Defines where a step of a story stands: finished, under way, or stopped on a problem.
 */
export type StoryMark = 'done' | 'failed' | 'now';

/**
 * Defines the plain-English milestones a change passes through, in the order a change usually
 * meets them.
 */
export type StoryKey =
  | 'changes'
  | 'checks'
  | 'ci'
  | 'code'
  | 'land'
  | 'left'
  | 'merged'
  | 'open'
  | 'pickup'
  | 'rebase'
  | 'review'
  | 'reviewAgain';

export interface StoryStep {
  detail: null | string;
  key: StoryKey;
  mark: StoryMark;
  text: string;
}

/**
 * One change told as steps: an issue picked up, and the pull request it became.
 */
export interface StoryFlow {
  /**
   * True where an agent of the developer's fleet wrote it, rather than a person by hand.
   */
  byAgent: boolean;
  /**
   * The problems the checks caught while the code was written, and how many of them are fixed.
   */
  caught: number;
  fixed: number;
  issue: null | number;
  leftOpen: boolean;
  merged: boolean;
  pullRequest: null | number;
  /**
   * When the story last moved, so the lane can show the change under way first.
   */
  since: number;
  steps: StoryStep[];
  title: string;
}

export interface StoryLane {
  flows: StoryFlow[];
  login: string;
  name: string;
}

export interface Story {
  /**
   * The agent each id belongs to, as the developer and the issue or pull request it works on.
   */
  agents: Record<
    string,
    { developer: null | string; issue: null | number; pullRequest: null | number }
  >;
  issueTitles: Record<number, string>;
  lanes: StoryLane[];
}

/**
 * Finds the step a flow tells under a milestone, where it stands at a mark.
 */
const stepAt = (flow: StoryFlow, key: StoryKey, mark: StoryMark): StoryStep | undefined =>
  flow.steps.find(step => step.key === key && step.mark === mark);

/**
 * Tells whether a step is under way.
 */
export const isUnderWay = (step: StoryStep): boolean => {
  switch (step.mark) {
    case 'done':
    case 'failed':
      return false;
    case 'now':
      return true;
  }
};

export const initialStory = (): Story => ({ agents: {}, issueTitles: {}, lanes: [] });

/**
 * Defines the milestones still ahead of a change, in order, for the dim "next" lines under the step
 * under way.
 */
export const StoryAhead: readonly { key: StoryKey; text: string }[] = [
  { key: 'open', text: 'Opens a PR' },
  { key: 'review', text: 'Gets reviewed' },
  { key: 'ci', text: 'Passes the tests' },
  { key: 'merged', text: 'Merges' },
];

const AheadOrder: readonly StoryKey[] = [
  'pickup',
  'code',
  'checks',
  'open',
  'review',
  'reviewAgain',
  'changes',
  'ci',
  'rebase',
  'land',
  'merged',
];

/**
 * The milestones still ahead of a flow, after the furthest one it has reached.
 */
export const aheadOf = (flow: StoryFlow): { key: StoryKey; text: string }[] => {
  if (flow.merged || flow.leftOpen) {
    return [];
  }
  const reached = Math.max(-1, ...flow.steps.map(step => AheadOrder.indexOf(step.key)));
  return StoryAhead.filter(step => AheadOrder.indexOf(step.key) > reached);
};

/**
 * Defines the step a review that asks for changes leaves, which makes the next one a second look.
 */
const ChangesAsked = 'Gets asked for changes';

/**
 * Defines what each pull request stage, in each status, adds to a story: the step's milestone, its
 * mark, its words and its grey detail line. A row that returns null leaves the story as it is.
 *
 * Every step reads as what the change does now, in the same few words whoever wrote it, so the two
 * developers' columns compare line for line.
 */
const StageSteps: Record<
  Stage,
  (
    status: StageStatus,
    text: string,
    flow: StoryFlow,
  ) => null | (Omit<StoryStep, 'detail'> & { detail?: null | string })
> = {
  address: (status, text) =>
    status === 'skipped'
      ? null
      : {
          detail: text,
          key: 'changes',
          mark: status === 'active' ? 'now' : 'done',
          text: 'Answers the review',
        },
  ci: (status, text) => {
    switch (status) {
      case 'active':
        return { detail: null, key: 'ci', mark: 'now', text: 'Runs the tests' };
      case 'done':
        return { detail: null, key: 'ci', mark: 'done', text: 'Passes the tests' };
      case 'failed':
        return { detail: text, key: 'ci', mark: 'failed', text: 'Fails the tests' };
      case 'fixed':
        return { detail: text, key: 'ci', mark: 'done', text: 'Fixes the failing tests' };
      case 'skipped':
        return null;
    }
  },
  land: (status, text) => {
    switch (status) {
      case 'active':
        return { detail: text, key: 'land', mark: 'now', text: 'Waits to merge' };
      case 'done':
      case 'failed':
      case 'fixed':
      case 'skipped':
        return null;
    }
  },
  open: (status, text) => {
    switch (status) {
      case 'active':
      case 'failed':
      case 'fixed':
      case 'skipped':
        return null;
      case 'done':
        return {
          detail: text.includes('stacked') ? text : null,
          key: 'open',
          mark: 'done',
          text: 'Opens a pull request',
        };
    }
  },
  rebase: (status, text) => {
    switch (status) {
      case 'active':
        return { detail: null, key: 'rebase', mark: 'now', text: 'Catches up with main' };
      case 'done':
        return { detail: null, key: 'rebase', mark: 'done', text: 'Catches up with main' };
      case 'failed':
        return { detail: text, key: 'rebase', mark: 'failed', text: 'Conflicts with main' };
      case 'fixed':
        return { detail: text, key: 'rebase', mark: 'done', text: 'Resolves the conflict' };
      case 'skipped':
        return null;
    }
  },
  review: (status, text, flow) => {
    /* A review after changes were asked for is the second look, and one after the author's own is
       somebody else's. Each is told on a line of its own. */
    const asked = flow.steps.some(step => step.text === ChangesAsked);
    const seen = stepAt(flow, 'review', 'done') !== undefined;
    const who = asked
      ? 'Gets reviewed again'
      : flow.byAgent && !seen
        ? 'Reviews its own work'
        : 'Gets reviewed';
    const key = asked || seen ? 'reviewAgain' : 'review';
    switch (status) {
      case 'active':
        return { detail: null, key, mark: 'now', text: who };
      case 'done':
        return { detail: text, key, mark: 'done', text: who };
      case 'failed':
        return { detail: text, key, mark: 'done', text: ChangesAsked };
      case 'fixed':
        return {
          detail: null,
          // The approval ends the look under way, or is a line of its own where none is.
          key: stepAt(flow, 'review', 'now') === undefined ? 'reviewAgain' : 'review',
          mark: 'done',
          text: 'Gets approved',
        };
      case 'skipped':
        return null;
    }
  },
};

const checksText = (flow: StoryFlow): string =>
  flow.fixed >= flow.caught
    ? `Fixes ${plural(flow.caught, 'problem')}`
    : `Fixes ${flow.fixed} of ${plural(flow.caught, 'problem')}`;

/**
 * The detail line in plain words: a log's "1 findings" reads "1 finding".
 */
const tidy = (detail: null | string): null | string =>
  detail === null || detail === '' ? null : singularCounts(detail);

const isWriting = (key: StoryKey): boolean => {
  switch (key) {
    case 'changes':
    case 'ci':
    case 'land':
    case 'left':
    case 'merged':
    case 'open':
    case 'rebase':
    case 'review':
    case 'reviewAgain':
      return false;
    case 'checks':
    case 'code':
    case 'pickup':
      return true;
  }
};

/**
 * Returns the flow with one milestone no longer under way, for an end that is not worth a line.
 */
const withEnded = (flow: StoryFlow, key: StoryKey): StoryFlow => ({
  ...flow,
  steps: flow.steps.map(step =>
    step.key === key && isUnderWay(step) ? { ...step, mark: 'done' } : step,
  ),
});

/**
 * Defines the milestone each pull request stage belongs to.
 */
const StageKey = {
  address: 'changes',
  ci: 'ci',
  land: 'land',
  open: 'open',
  rebase: 'rebase',
  review: 'review',
} as const satisfies Record<Stage, StoryKey>;

/**
 * Returns the flow with one step added. A milestone is told once: its new step replaces any
 * earlier one, so a change that waits in the merge queue twice, or fails its tests and then fixes
 * them, reads as one line. Writing is over once anything follows it; a review and a test run go on
 * at once, so each stays under way until its own end is told, where it stood.
 */
const withStep = (flow: StoryFlow, step: StoryStep, display: number): StoryFlow => {
  const told = { ...step, detail: tidy(step.detail) };
  const under = stepAt(flow, step.key, 'now') !== undefined;
  const steps = flow.steps.flatMap(old => {
    if (old.key === step.key) {
      return under ? [told] : [];
    }
    return [isUnderWay(old) && isWriting(old.key) ? { ...old, mark: 'done' as const } : old];
  });
  return { ...flow, since: display, steps: under ? steps : [...steps, told] };
};

const laneOf = (story: Story, login: string): StoryLane => {
  const known = story.lanes.find(lane => lane.login === login);
  if (known !== undefined) {
    return known;
  }
  const lane = { flows: [], login, name: login };
  story.lanes = [...story.lanes, lane];
  return lane;
};

/**
 * Applies a change to the flow that matches, in whichever lane holds it, or to a new flow in the
 * lane named.
 */
const update = (
  story: Story,
  match: (flow: StoryFlow) => boolean,
  login: null | string,
  create: (() => StoryFlow) | null,
  change: (flow: StoryFlow) => StoryFlow,
): Story => {
  for (const lane of story.lanes) {
    const found = lane.flows.find(match);
    if (found !== undefined) {
      const flows = lane.flows.map(flow => (flow === found ? change(flow) : flow));
      return {
        ...story,
        lanes: story.lanes.map(other => (other === lane ? { ...lane, flows } : other)),
      };
    }
  }
  if (create === null || login === null) {
    return story;
  }
  const next = { ...story };
  const lane = laneOf(next, login);
  const added = { ...lane, flows: [...lane.flows, change(create())] };
  return { ...next, lanes: next.lanes.map(other => (other.login === login ? added : other)) };
};

const blank = (
  title: string,
  issue: null | number,
  pullRequest: null | number,
  byAgent: boolean,
): StoryFlow => ({
  byAgent,
  caught: 0,
  fixed: 0,
  issue,
  leftOpen: false,
  merged: false,
  pullRequest,
  since: 0,
  steps: [],
  title,
});

const ofPull = (pullRequest: number) => (flow: StoryFlow) => flow.pullRequest === pullRequest;

/**
 * The flow an agent works on: its pull request's, else its issue's.
 */
const ofAgent = (story: Story, agentId: null | string): ((flow: StoryFlow) => boolean) | null => {
  const agent = agentId === null ? undefined : story.agents[agentId];
  if (agent === undefined) {
    return null;
  }
  return flow =>
    (agent.pullRequest !== null && flow.pullRequest === agent.pullRequest) ||
    (agent.issue !== null && flow.issue === agent.issue);
};

/**
 * Returns the flow with one problem fewer, for one that was dismissed and so was none. With no
 * other caught, the code is what is being written again.
 */
const withoutOne = (flow: StoryFlow): StoryFlow => {
  const counted = { ...flow, caught: Math.max(0, flow.caught - 1) };
  const checks = stepAt(flow, 'checks', 'now') ?? stepAt(flow, 'checks', 'done');
  const code = stepAt(flow, 'code', 'done');
  return {
    ...counted,
    steps:
      checks === undefined
        ? flow.steps
        : counted.caught > 0
          ? flow.steps.map(step =>
              step === checks ? { ...step, text: checksText(counted) } : step,
            )
          : flow.steps
              .filter(step => step !== checks)
              .map(step => (step === code ? { ...step, mark: checks.mark } : step)),
  };
};

/**
 * Returns a step as the flow it joins tells it: the first review of an agent's work is its own.
 */
const inOwnWords = (flow: StoryFlow, step: StoryStep): StoryStep =>
  flow.byAgent && step.text === 'Gets reviewed' ? { ...step, text: 'Reviews its own work' } : step;

/**
 * Returns the story with one flow where a pull request was told before the issue it closes: the
 * work on the issue, then what its pull request went through since.
 */
const joined = (
  story: Story,
  { issue, pullRequest }: Pick<Extract<RunEvent, { kind: 'pr.state' }>, 'issue' | 'pullRequest'>,
): Story => ({
  ...story,
  lanes: story.lanes.map(lane => {
    const work = lane.flows.find(flow => issue !== null && flow.issue === issue);
    const opened = lane.flows.find(flow => flow.pullRequest === pullRequest && flow !== work);
    return work === undefined || opened === undefined
      ? lane
      : {
          ...lane,
          flows: lane.flows.flatMap(flow =>
            flow === opened
              ? []
              : flow === work
                ? [
                    opened.steps.reduce(
                      (to, step) => withStep(to, inOwnWords(to, step), opened.since),
                      work,
                    ),
                  ]
                : [flow],
          ),
        };
  }),
});

/**
 * Returns the story one event adds to. Every change a viewer can follow comes from this one table
 * of events and the stage table above.
 */
export const reduceStory = (story: Story, event: RunEvent, display: number): Story => {
  switch (event.kind) {
    case 'agent.activity':
    case 'agent.finished':
    case 'agent.moved':
    case 'agent.progress':
    case 'agent.said':
    case 'caption':
    case 'chat.answered':
    case 'chat.message':
    case 'chat.plan':
    case 'chat.prompt':
    case 'chat.question':
    case 'chat.tool':
    case 'chat.turn':
    case 'check.run':
    case 'ci.job':
    case 'ci.run':
    case 'ci.step':
    case 'code.written':
    case 'commit.run':
    case 'decision':
    case 'developer.left':
    case 'fix.applied':
    case 'gate.advised':
    case 'gate.released':
    case 'guard':
    case 'human.input':
    case 'judge.run':
    case 'ledger':
    case 'metrics':
    case 'node.ended':
    case 'node.rules':
    case 'node.started':
    case 'node.state':
    case 'node.step':
    case 'owed.changed':
    case 'prose.deferred':
    case 'review.posted':
    case 'rule.read':
    case 'run.finished':
    case 'run.paused':
    case 'session.state':
    case 'stop.run':
    case 'unattended':
      return story;
    case 'agent.launched': {
      const developer = event.developer ?? null;
      const next = {
        ...story,
        agents: {
          ...story.agents,
          [event.agentId]: { developer, issue: event.issue, pullRequest: event.pullRequest },
        },
      };
      if (event.agentType !== 'planned-code-writer' || event.issue === null) {
        return next;
      }
      const issue = event.issue;
      const title = story.issueTitles[issue] ?? event.description;
      return update(
        next,
        flow => flow.issue === issue,
        developer,
        () => blank(title, issue, null, true),
        flow =>
          withStep(
            withStep(
              flow,
              {
                detail: null,
                key: 'pickup',
                mark: 'done',
                text: `Picks up issue #${issue}`,
              },
              display,
            ),
            { detail: null, key: 'code', mark: 'now', text: 'Writes the code' },
            display,
          ),
      );
    }
    case 'developer.joined':
      return story.lanes.some(lane => lane.login === event.developer)
        ? story
        : {
            ...story,
            lanes: [...story.lanes, { flows: [], login: event.developer, name: event.name }],
          };
    case 'finding.dismissed': {
      const match = ofAgent(story, event.agentId);
      return match === null ? story : update(story, match, null, null, withoutOne);
    }
    case 'finding.fixed':
    case 'finding.raised': {
      const match = ofAgent(story, event.agentId);
      if (match === null || event.stage === 'ci') {
        return story;
      }
      return update(story, match, null, null, flow => {
        /* Checks are told while the code is written; later findings belong to the steps that fix
           them. */
        const last = flow.steps[flow.steps.length - 1]?.key;
        if (last !== 'code' && last !== 'checks') {
          return flow;
        }
        const counted =
          event.kind === 'finding.raised'
            ? { ...flow, caught: flow.caught + 1 }
            : { ...flow, fixed: flow.fixed + 1 };
        const step: StoryStep = {
          detail: null,
          key: 'checks',
          // The agent is still at work until its pull request opens, whatever is fixed so far.
          mark: 'now',
          text: checksText(counted),
        };
        return withStep(counted, step, display);
      });
    }
    case 'gate.held': {
      const match = ofAgent(story, event.agentId);
      return match === null
        ? story
        : update(story, match, null, null, flow => {
            const last = flow.steps.at(-1);
            switch (last?.key) {
              case 'changes':
              case 'checks':
              case 'ci':
              case 'land':
              case 'left':
              case 'merged':
              case 'open':
              case 'pickup':
              case 'rebase':
              case 'review':
              case 'reviewAgain':
              case undefined:
                return flow;
              case 'code':
                return withStep(
                  flow,
                  {
                    ...last,
                    detail: `reads ${plural(event.rules.length, 'rule')} before its first write`,
                  },
                  display,
                );
            }
          });
    }
    case 'issue.state': {
      const titled = {
        ...story,
        issueTitles: { ...story.issueTitles, [event.issue]: event.title },
      };
      return event.pullRequest === null
        ? titled
        : update(
            titled,
            flow => flow.issue === event.issue,
            null,
            null,
            flow => ({ ...flow, pullRequest: event.pullRequest }),
          );
    }
    case 'pr.stage': {
      return update(story, ofPull(event.pullRequest), null, null, flow => {
        if (flow.merged) {
          return flow;
        }
        const step = StageSteps[event.operation](event.status, event.text, flow);
        if (step !== null) {
          return withStep(flow, { detail: null, ...step }, display);
        }
        switch (event.status) {
          case 'active':
            return flow;
          case 'done':
          case 'failed':
          case 'fixed':
          case 'skipped':
            return withEnded(flow, StageKey[event.operation]);
        }
      });
    }
    case 'pr.state':
      return update(
        joined(story, event),
        flow =>
          flow.pullRequest === event.pullRequest ||
          (event.issue !== null && flow.issue === event.issue),
        event.author,
        () => blank(event.title, event.issue, event.pullRequest, false),
        flow => {
          const named = { ...flow, pullRequest: event.pullRequest };
          if (event.merged && !flow.merged) {
            const done = withStep(
              named,
              { detail: null, key: 'merged', mark: 'done', text: 'Merges' },
              display,
            );
            return {
              ...done,
              merged: true,
              steps: done.steps.map(step => ({ ...step, mark: 'done' as const })),
            };
          }
          if (event.leftOpen && !flow.leftOpen) {
            return {
              ...withStep(
                named,
                { detail: null, key: 'left', mark: 'done', text: 'Waits for a person' },
                display,
              ),
              leftOpen: true,
            };
          }
          return named;
        },
      );
    case 'run.started':
      return {
        ...story,
        lanes: (
          event.developers ?? [
            { login: event.you, name: 'You' },
            { login: event.teammate, name: 'Teammate' },
          ]
        ).map(developer => ({ flows: [], login: developer.login, name: developer.name })),
      };
    case 'thread.replied':
      /* A reply means a review was posted, even one from before the run, so the story says so where
         it happened. */
      return update(story, ofPull(event.pullRequest), null, null, flow => {
        if (flow.steps.some(step => step.key === 'review')) {
          return flow;
        }
        const at = flow.steps.findIndex(step => step.key !== 'open');
        const reviewed: StoryStep = {
          detail: null,
          key: 'review',
          mark: 'done',
          text: 'Gets reviewed',
        };
        const steps =
          at === -1
            ? [...flow.steps, reviewed]
            : [...flow.steps.slice(0, at), reviewed, ...flow.steps.slice(at)];
        return { ...flow, steps };
      });
  }
};
