import type { Actor, RunEvent, Stage, StageStatus } from './events.ts';

/**
 * Defines where a step of a story stands: finished, under way, or stopped on a problem.
 */
export type StoryMark = 'done' | 'failed' | 'now';

/**
 * Defines the plain-English milestones a change passes through, in the order a change usually meets them.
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
  | 'rereview'
  | 'review';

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

export const initialStory = (): Story => ({ agents: {}, issueTitles: {}, lanes: [] });

/**
 * Defines the milestones still ahead of a change, in order, for the dim "next" lines under the step under way.
 */
export const StoryAhead: readonly { key: StoryKey; text: string }[] = [
  { key: 'open', text: 'Opens a pull request' },
  { key: 'review', text: 'Gets reviewed' },
  { key: 'ci', text: 'Automated tests run' },
  { key: 'merged', text: 'Merged' },
];

const AheadOrder: readonly StoryKey[] = [
  'pickup',
  'code',
  'checks',
  'open',
  'review',
  'rereview',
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

const byHand = (actor: Actor): string => (actor === 'agent' ? '' : ' by hand');

/**
 * Defines what each pull request stage, in each status, adds to a story: the step's milestone, its mark, its words
 * and its grey detail line. A row that returns null leaves the story as it is.
 */
const StageSteps: Record<
  Stage,
  (
    status: StageStatus,
    actor: Actor,
    text: string,
    flow: StoryFlow,
  ) => (Omit<StoryStep, 'detail'> & { detail?: null | string }) | null
> = {
  address: (status, actor, text) =>
    status === 'skipped'
      ? null
      : {
          detail: text,
          key: 'changes',
          mark: status === 'active' ? 'now' : 'done',
          text: `Makes the changes${byHand(actor)}`,
        },
  ci: (status, actor, text) =>
    status === 'failed'
      ? { detail: text, key: 'ci', mark: 'failed', text: 'Automated tests fail' }
      : status === 'fixed'
        ? { detail: text, key: 'ci', mark: 'done', text: 'Automated tests fail; fixes them' }
        : status === 'active'
          ? { detail: null, key: 'ci', mark: 'now', text: 'Automated tests run' }
          : status === 'done'
            ? { detail: null, key: 'ci', mark: 'done', text: 'Automated tests pass' }
            : null,
  land: (status, _actor, text) =>
    status === 'active'
      ? { detail: text, key: 'land', mark: 'now', text: 'Waits its turn to merge' }
      : null,
  open: (status, actor, text) =>
    status === 'done'
      ? {
          detail: /stacked/.test(text) ? text : null,
          key: 'open',
          mark: 'done',
          text: `Opens a pull request${byHand(actor)}`,
        }
      : null,
  rebase: (status, _actor, text) =>
    status === 'failed'
      ? { detail: text, key: 'rebase', mark: 'failed', text: 'Another change got there first' }
      : status === 'fixed'
        ? {
            detail: text,
            key: 'rebase',
            mark: 'done',
            text: 'Another change got there first; catches up',
          }
        : status === 'done'
          ? { detail: null, key: 'rebase', mark: 'done', text: 'Brings the branch up to date' }
          : status === 'active'
            ? { detail: null, key: 'rebase', mark: 'now', text: 'Brings the branch up to date' }
            : null,
  review: (status, _actor, text, flow) => {
    // A review after changes were asked for is the second look, told on a line of its own.
    const again = flow.steps.some(step => step.text === 'Reviewer asks for changes');
    const who = again
      ? 'Reviews it again'
      : flow.byAgent
        ? 'Reviews its own work'
        : 'An agent reviews it';
    const key = again ? 'rereview' : 'review';
    switch (status) {
      case 'active':
        return { detail: null, key, mark: 'now', text: who };
      case 'done':
        return { detail: text, key, mark: 'done', text: who };
      case 'failed':
        return { detail: text, key: 'review', mark: 'done', text: 'Reviewer asks for changes' };
      case 'fixed':
        return { detail: null, key: 'rereview', mark: 'done', text: 'Approved on a second look' };
      default:
        return null;
    }
  },
};

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

const checksText = (flow: StoryFlow): string =>
  flow.fixed >= flow.caught
    ? `Checks catch ${plural(flow.caught, 'problem')}; fixed on their own`
    : `Checks catch ${plural(flow.caught, 'problem')}`;

/**
 * The detail line in plain words: a log's "1 findings" reads "1 finding".
 */
const tidy = (detail: null | string): null | string =>
  detail === null || detail === ''
    ? null
    : detail.replace(/\b1 (finding|comment|thread|error|spec)s\b/g, '1 $1');

/**
 * The flow with one step added. A milestone is told once: its new step replaces any earlier one, so a change that
 * waits in the merge queue twice, or fails its tests and then fixes them, reads as one line. The step under way before
 * it is finished.
 */
const withStep = (flow: StoryFlow, step: StoryStep, display: number): StoryFlow => {
  const kept = flow.steps
    .filter(old => old.key !== step.key)
    .map(old => (old.mark === 'now' ? { ...old, mark: 'done' as const } : old));
  return { ...flow, since: display, steps: [...kept, { ...step, detail: tidy(step.detail) }] };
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
 * Applies a change to the flow that matches, in whichever lane holds it, or to a new flow in the lane named.
 */
const update = (
  story: Story,
  match: (flow: StoryFlow) => boolean,
  login: null | string,
  create: (() => StoryFlow) | null,
  change: (flow: StoryFlow) => StoryFlow,
): Story => {
  for (const lane of story.lanes) {
    const index = lane.flows.findIndex(match);
    if (index >= 0) {
      const flows = [...lane.flows];
      flows[index] = change(flows[index]!);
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
 * The story one event adds to. Every change a viewer can follow comes from this one table of events and the stage
 * table above.
 */
export const reduceStory = (story: Story, event: RunEvent, display: number): Story => {
  switch (event.kind) {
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
    case 'agent.launched': {
      const developer = event.developer ?? null;
      const next = {
        ...story,
        agents: {
          ...story.agents,
          [event.agentId]: { developer, issue: event.issue, pullRequest: event.pullRequest },
        },
      };
      if (event.agentType !== 'issue-implementer' || event.issue === null) {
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
                text: `Picks up issue #${issue}: ${title}`,
              },
              display,
            ),
            { detail: null, key: 'code', mark: 'now', text: 'Writes the code' },
            display,
          ),
      );
    }
    case 'gate.held': {
      const match = ofAgent(story, event.agentId);
      return match === null
        ? story
        : update(story, match, null, null, flow => {
            const last = flow.steps[flow.steps.length - 1];
            return last?.key === 'code'
              ? withStep(
                  flow,
                  {
                    ...last,
                    detail: `reads ${plural(event.rules.length, 'rule')} before its first write`,
                  },
                  display,
                )
              : flow;
          });
    }
    case 'finding.raised':
    case 'finding.fixed': {
      const match = ofAgent(story, event.agentId);
      if (match === null || event.stage === 'ci') {
        return story;
      }
      return update(story, match, null, null, flow => {
        // Checks are told while the code is written; later findings belong to the steps that fix them.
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
          mark: counted.fixed >= counted.caught ? 'done' : 'now',
          text: checksText(counted),
        };
        return withStep(counted, step, display);
      });
    }
    case 'pr.state':
      return update(
        story,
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
              { detail: null, key: 'merged', mark: 'done', text: 'Merged' },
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
                { detail: null, key: 'left', mark: 'done', text: 'Left for a person to decide' },
                display,
              ),
              leftOpen: true,
            };
          }
          return named;
        },
      );
    case 'thread.replied':
      // A reply means a review was posted, even one from before the run, so the story says so where it happened.
      return update(story, ofPull(event.pullRequest), null, null, flow => {
        if (flow.steps.some(step => step.key === 'review')) {
          return flow;
        }
        const at = flow.steps.findIndex(step => step.key !== 'open');
        const reviewed: StoryStep = { detail: null, key: 'review', mark: 'done', text: 'Gets reviewed' };
        const steps =
          at === -1 ? [...flow.steps, reviewed] : [...flow.steps.slice(0, at), reviewed, ...flow.steps.slice(at)];
        return { ...flow, steps };
      });
    case 'pr.stage': {
      return update(story, ofPull(event.pullRequest), null, null, flow => {
        if (flow.merged) {
          return flow;
        }
        const step = StageSteps[event.operation](event.status, event.actor, event.text, flow);
        return step === null ? flow : withStep(flow, { detail: null, ...step }, display);
      });
    }
    default:
      return story;
  }
};
