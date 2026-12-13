import type { ChatChoice, CiFailure, NodeKind, RunEvent } from '../events.ts';
import type { TimedEvent } from '../player.ts';
import type { AgentWork, CallState, StepOf, WorkStep } from './work.ts';

import { readable, withoutMachine } from '../words.ts';

import {
  adviseWrite,
  changeFile,
  holdWrite,
  openFindings,
  openNotice,
  passCheck,
  readRule,
  releaseWrite,
  ruleAt,
  runCommit,
  runStop,
  withCall,
  withStep,
} from './work.ts';

type EventOf<Kind extends RunEvent['kind']> = Extract<RunEvent, { kind: Kind }>;

/**
 * Defines one entry of a developer's conversation with Claude.
 */
export type ChatEntry =
  | {
      /**
       * The session's own steps it stands for, as a range of the conversation's.
       */
      from: number;
      kind: 'work';
      to: number;
    }
  | {
      answer: null | string;
      choices: readonly ChatChoice[];
      id: string;
      kind: 'question';
      prompt: string;
    }
  | {
      detail: null | string;
      endedAt: null | number;
      id: string;
      kind: 'skill';
      name: string;
      startedAt: number;
      state: CallState;
      summary: null | string;
    }
  | { failures: readonly string[]; kind: 'ci'; pullRequest: number; state: 'failed' | 'passed' }
  | {
      id: string;
      issue: number;
      kind: 'plan';
      lines: EventOf<'chat.plan'>['lines'];
      revision: number;
    }
  | { id: string; kind: 'agent' }
  | { kind: 'message' | 'prompt'; text: string };

/**
 * Defines a file the background judge is reading now, beside whatever its agent does.
 */
export interface JudgeRun {
  file: string;
  rules: number;
  startedAt: number;
}

/**
 * Defines what a developer's work has run up and not settled, over how many files.
 */
export interface Owed {
  files: number;
  now: number;
}

export type OpenQuestion = Extract<ChatEntry, { kind: 'question' }>;
export type ProposedPlan = Extract<ChatEntry, { kind: 'plan' }>;

/**
 * Defines everything one developer and Claude have said to each other, and the work it set off.
 */
export interface Conversation {
  agents: ReadonlyMap<string, AgentWork>;
  entries: readonly ChatEntry[];
  /**
   * Whether nothing of this developer's runs, so the next words are theirs.
   */
  isYourMove: boolean;
  judges: ReadonlyMap<string, JudgeRun>;
  login: string;
  /**
   * The place of the developer's color in the palette.
   */
  mark: number;
  /**
   * The model the session answers with, or null until the run names it.
   */
  model: null | string;
  name: string;
  owed: Readonly<Record<EventOf<'owed.changed'>['what'], Owed>>;
  /**
   * The run second of the last prompt, which the working line counts from.
   */
  promptedAt: null | number;
  /**
   * What the session did itself, outside any agent.
   */
  steps: readonly WorkStep[];
}

interface WorkNode {
  developer: string;
  kind: NodeKind;
  parent: null | string;
}

interface PullRequestChecks {
  author: null | string;
  failures: readonly string[];
  state: 'failed' | 'passed' | null;
}

/**
 * Defines the conversations a run holds, and how many of its events they already carry.
 */
export interface Chat {
  conversations: readonly Conversation[];
  count: number;
  /**
   * Where each piece of work sits, by the id the run's events name it with.
   */
  nodes: ReadonlyMap<string, WorkNode>;
  pullRequests: ReadonlyMap<number, PullRequestChecks>;
}

export const initialChat = (
  developers: readonly { readonly id: string; readonly name: string }[],
): Chat => ({
  conversations: developers.map(({ id, name }, mark) => ({
    agents: new Map(),
    entries: [],
    isYourMove: true,
    judges: new Map(),
    login: id,
    mark,
    model: null,
    name,
    owed: { 'doc-blocks': { files: 0, now: 0 }, findings: { files: 0, now: 0 } },
    promptedAt: null,
    steps: [],
  })),
  count: 0,
  nodes: new Map(),
  pullRequests: new Map(),
});

const AllChoices: readonly ChatChoice[] = ['y', 'a', 'n'];

/**
 * Defines whose work an event is: a developer's session, or an agent it set off.
 */
interface Owner {
  agent: null | string;
  login: string;
}

const updated = (
  chat: Chat,
  login: string,
  change: (conversation: Conversation) => Conversation,
): Chat => ({
  ...chat,
  conversations: chat.conversations.map(conversation =>
    conversation.login === login ? change(conversation) : conversation,
  ),
});

const withEntry = (chat: Chat, login: string, entry: ChatEntry): Chat =>
  updated(chat, login, conversation => ({
    ...conversation,
    entries: [...conversation.entries, entry],
  }));

/**
 * Defines how a plan opens: its title, at the start of a line, or a sentence of the session's own.
 */
const PlanTitles = [
  /^\W*Plan for #(\d+)/m,
  /^\W*(?:(?:here(?:['’]s| is)|this is) )?(?:the|my|a)(?: \w+)? plan for (?:issue )?#?(\d+)/i,
] as const;

/**
 * Defines the lines a message has at least where it gives a plan and does not only speak of one.
 */
const PlanLines = 3;

/**
 * Reads the plan a live session gives as a message, with what it says before it. What the plan
 * changed is every line the plan of the same issue before it did not have.
 */
export const planIn = (
  text: string,
  entries: readonly ChatEntry[],
): null | { before: string; plan: ProposedPlan } => {
  const title = PlanTitles.map(pattern => pattern.exec(text)).find(match => match !== null);
  const issue = title?.at(1);
  const said = text
    .slice(title?.index)
    .replace(/^[\s#]+/, '')
    .split('\n')
    .map(line => line.replaceAll(/\*\*|`/g, '').trimEnd())
    .filter(line => line !== '');
  if (title === undefined || issue === undefined || said.length < PlanLines) {
    return null;
  }
  const id = `message/${issue}`;
  const earlier = entries.filter(
    (entry): entry is ProposedPlan => entry.kind === 'plan' && entry.id === id,
  );
  const known = earlier.at(-1)?.lines.map(line => line.text);
  return {
    before: text.slice(0, title.index).trim(),
    plan: {
      id,
      issue: Number(issue),
      kind: 'plan',
      lines: said.map(line => ({
        isChanged: known !== undefined && !known.includes(line),
        text: line,
      })),
      revision: earlier.length,
    },
  };
};

/**
 * Defines the skills whose report gives a plan that stands on a draft pull request.
 */
const DraftPlanSkills: ReadonlySet<string> = new Set(['docs-revising-plan', 'docs-writing-plan']);

/**
 * Reads the report a live session closes a plan page with, which names the pull request the plan
 * stands on. A revision reports what changed and not the whole plan, so it has an id of its own and
 * leaves the plan before it in full.
 */
const draftPlanIn = (text: string, entries: readonly ChatEntry[]): null | ProposedPlan => {
  const asked = entries.slice(entries.findLastIndex(({ kind }) => kind === 'prompt'));
  const skill = asked.findLast(entry => entry.kind === 'skill');
  const said = text.split('\n').filter(line => line.trim() !== '');
  const pullRequest = [/\b(?:PR|pull request) #?(\d+)/i, /\b(?:PR|pull request)\b[^\n]*?#(\d+)/i]
    .map(pattern => pattern.exec(text)?.at(1))
    .find(number => number !== undefined);
  if (
    skill?.kind !== 'skill' ||
    !DraftPlanSkills.has(skill.name) ||
    said.length < PlanLines ||
    pullRequest === undefined
  ) {
    return null;
  }
  const id = `pull/${pullRequest}/`;
  const earlier = entries.filter(
    (entry): entry is ProposedPlan => entry.kind === 'plan' && entry.id.startsWith(id),
  );
  const named = [text, ...asked.flatMap(entry => (entry.kind === 'prompt' ? entry.text : []))]
    .map(words => /\bissue #?(\d+)/i.exec(words)?.at(1))
    .find(number => number !== undefined);
  const issue = earlier.at(0)?.issue ?? Number(named);
  return Number.isNaN(issue)
    ? null
    : {
        id: `${id}${earlier.length}`,
        issue,
        kind: 'plan',
        lines: [`Plan for #${issue} on draft PR #${pullRequest}`, ...said].map(line => ({
          isChanged: false,
          text: line,
        })),
        revision: earlier.length,
      };
};

/**
 * Returns what a session's message adds to the conversation: its words, and the plan it gives.
 */
const messageOf = (text: string, entries: readonly ChatEntry[]): readonly ChatEntry[] => {
  const found = planIn(text, entries);
  return found === null
    ? [draftPlanIn(text, entries) ?? { kind: 'message', text }]
    : [
        ...(found.before === '' ? [] : [{ kind: 'message' as const, text: found.before }]),
        found.plan,
      ];
};

/**
 * Finds the agent a node's work belongs to, or the session itself where no agent holds it.
 */
const ownerOf = (chat: Chat, id: null | string): null | Owner => {
  const node = id === null ? undefined : chat.nodes.get(id);
  if (id === null || node === undefined) {
    return null;
  }
  switch (node.kind) {
    case 'agent':
      return { agent: id, login: node.developer };
    case 'session':
    case 'skill':
      return ownerOf(chat, node.parent) ?? { agent: null, login: node.developer };
  }
};

/**
 * Changes an agent's steps, or the session's own, whose new ones join the entry they follow.
 */
const withSteps = (
  chat: Chat,
  owner: null | Owner,
  change: (steps: readonly WorkStep[]) => readonly WorkStep[],
): Chat => {
  if (owner === null) {
    return chat;
  }
  return updated(chat, owner.login, conversation => {
    const agent = owner.agent === null ? undefined : conversation.agents.get(owner.agent);
    if (agent !== undefined) {
      return {
        ...conversation,
        agents: new Map([
          ...conversation.agents,
          [agent.id, { ...agent, steps: change(agent.steps) }],
        ]),
      };
    }
    const steps = change(conversation.steps);
    const last = conversation.entries.at(-1);
    if (steps.length === conversation.steps.length) {
      return { ...conversation, steps };
    }
    return {
      ...conversation,
      entries:
        last?.kind === 'work'
          ? conversation.entries.with(-1, { ...last, to: steps.length })
          : [
              ...conversation.entries,
              { from: conversation.steps.length, kind: 'work', to: steps.length },
            ],
      steps,
    };
  });
};

const withAgent = (
  chat: Chat,
  id: string,
  change: (agent: AgentWork) => Partial<AgentWork>,
): Chat => {
  const node = chat.nodes.get(id);
  return node === undefined
    ? chat
    : updated(chat, node.developer, conversation => {
        const agent = conversation.agents.get(id);
        return agent === undefined
          ? conversation
          : {
              ...conversation,
              agents: new Map([...conversation.agents, [id, { ...agent, ...change(agent) }]]),
            };
      });
};

const startNode = (
  chat: Chat,
  { developer, id, label, model, name, node, parent }: EventOf<'node.started'>,
  at: number,
): Chat => {
  const known: Chat = {
    ...chat,
    nodes: new Map([...chat.nodes, [id, { developer, kind: node, parent }]]),
  };
  switch (node) {
    case 'agent': {
      const launcher = ownerOf(chat, parent)?.agent ?? null;
      const started = updated(known, developer, conversation => ({
        ...conversation,
        agents: new Map<string, AgentWork>([
          ...conversation.agents,
          [
            id,
            {
              endedAt: null,
              id,
              issue: null,
              model: model ?? null,
              parent: launcher,
              pullRequest: null,
              startedAt: at,
              state: 'running',
              status: null,
              steps: [],
              summary: null,
              task: label ?? '',
              type: name,
            },
          ],
        ]),
      }));
      return launcher === null
        ? withEntry(started, developer, { id, kind: 'agent' })
        : withSteps(started, { agent: launcher, login: developer }, steps =>
            withStep(steps, { agent: id, id, kind: 'agent' }),
          );
    }
    case 'session':
      return model === undefined || parent !== null
        ? known
        : updated(known, developer, conversation => ({ ...conversation, model }));
    case 'skill':
      return withEntry(known, developer, {
        detail: label ?? null,
        endedAt: null,
        id,
        kind: 'skill',
        name,
        startedAt: at,
        state: 'running',
        summary: null,
      });
  }
};

const endNode = (chat: Chat, { id, state, summary }: EventOf<'node.ended'>, at: number): Chat => {
  const node = chat.nodes.get(id);
  switch (node?.kind) {
    case 'agent':
      return withAgent(chat, id, () => ({
        endedAt: at,
        state,
        summary: summary ?? null,
      }));
    case 'session':
    case undefined:
      return chat;
    case 'skill':
      return updated(chat, node.developer, conversation => ({
        ...conversation,
        entries: conversation.entries.map(entry =>
          entry.kind === 'skill' && entry.id === id
            ? { ...entry, endedAt: at, state, summary: summary ?? null }
            : entry,
        ),
      }));
  }
};

/**
 * Defines a call that commits, which the run tells step by step.
 */
const CommitCall = /^git (?:-C \S+ )?commit\b/;

/**
 * Returns whether a call is the one that made a commit the run tells step by step, where it goes by
 * what it is for and not by its command. Its commit starts just before it, so it is never begun.
 */
const isTellingCommit = (
  steps: readonly WorkStep[],
  { detail, id, state, tool }: Pick<StepOf<'call'>, 'detail' | 'id' | 'state' | 'tool'>,
): boolean => {
  if (tool !== 'Bash' || !/\bcommit\b/i.test(detail) || steps.some(step => step.id === id)) {
    return false;
  }
  const commit = steps.findLast((step): step is StepOf<'commit'> => step.kind === 'commit');
  switch (state) {
    case 'done':
    case 'failed':
    case 'held':
      return commit !== undefined;
    case 'running':
      return commit?.sha === null && commit.refusal === null;
  }
};

/**
 * Defines the calls the run tells another way too: a skill and an agent as nodes, and a hook or a
 * review stage as a check, a finding or a step.
 */
const ToldElsewhere: ReadonlySet<string> = new Set([
  'After write',
  'Commit hook',
  'Push hook',
  'Review',
  'Skill',
  'Stop hook',
]);

/**
 * Defines a message that only reports a CI run, which the pull request's own state tells.
 */
const CiReport = /^CI (?:(?:passed|started) on #\d+\.$|failed on #\d+:\n)/;

const called = (
  chat: Chat,
  {
    detail,
    developer,
    id,
    result,
    state = result === undefined ? 'running' : 'done',
    tool,
  }: EventOf<'chat.tool'>,
): Chat => {
  if (tool === 'Agent') {
    switch (state) {
      case 'done':
      case 'failed':
        return chat;
      case 'held':
        // A launch a hook denied has no agent to tell it, so it is told as a call.
        break;
      case 'running':
        return result === undefined
          ? chat
          : withAgent(chat, id, () => ({ status: withoutMachine(result) }));
    }
  }
  if (ToldElsewhere.has(tool) || (tool === 'Bash' && CommitCall.test(detail))) {
    return chat;
  }
  const agent = id.slice(0, Math.max(0, id.lastIndexOf(':')));
  const owner = ownerOf(chat, agent) ?? { agent: null, login: developer };
  const rule = tool === 'Read' ? ruleAt(detail) : null;
  if (rule !== null) {
    switch (state) {
      case 'done':
        return withSteps(chat, owner, steps =>
          readRule(steps, { id, rule, title: result ?? null }),
        );
      case 'failed':
      case 'held':
      case 'running':
        return chat;
    }
  }
  return withSteps(chat, owner, steps =>
    isTellingCommit(steps, { detail, id, state, tool })
      ? steps
      : withCall(steps, {
          change: null,
          detail: tool === 'Bash' ? withoutMachine(detail) : detail,
          id,
          kind: 'call',
          result: result === undefined ? null : withoutMachine(readable(result)),
          state,
          tool,
        }),
  );
};

const checked = (
  chat: Chat,
  { agentId, check, detail, file, seq, stage, state }: EventOf<'check.run'>,
  raisedAt: number,
): Chat => {
  switch (stage) {
    case 'after-write':
    case 'ci':
    case undefined:
    case 'write-gate':
      return chat;
    case 'commit':
    case 'push':
    case 'stop':
  }
  const owner = ownerOf(chat, agentId);
  switch (state) {
    case 'failed':
      return withSteps(chat, owner, steps =>
        // A finding told in full has its own line.
        openFindings(steps).some(
          finding => finding.stage === stage && (finding.check === null || finding.check === check),
        )
          ? steps
          : withStep(steps, {
              check,
              file: file ?? null,
              fix: null,
              fixedBy: null,
              id: `check:${seq}`,
              isJudged: false,
              kind: 'finding',
              line: null,
              message: `${check}: ${detail ?? 'failed'}`,
              notice: openNotice(steps, stage),
              raisedAt,
              stage,
              tool: null,
            }),
      );
    case 'passed':
      return file === undefined
        ? withSteps(chat, owner, steps => passCheck(steps, { check, id: `check:${seq}`, stage }))
        : chat;
    case 'started':
      return chat;
  }
};

const NoteStates = {
  done: 'ok',
  failed: 'failed',
  held: 'ok',
  running: 'ok',
} as const satisfies Record<EventOf<'node.step'>['state'], StepOf<'note'>['state']>;

const stepped = (chat: Chat, { id, seq, state, step, text }: EventOf<'node.step'>): Chat => {
  switch (step) {
    case 'check':
      // Any other check is told as the finding it made, or as the checks that passed.
      if (!text.startsWith('committed')) {
        return chat;
      }
      break;
    case 'gate':
      return chat;
    case 'note':
      if (/^CI (?:passed|failed) on/.test(text)) {
        return chat;
      }
      break;
    case 'ci':
    case 'merge':
    case 'push':
    case 'rebase':
    case 'review':
  }
  return withSteps(chat, ownerOf(chat, id), steps =>
    // A commit the run tells step by step has a line of its own.
    text.startsWith('committed') && steps.some(({ kind }) => kind === 'commit')
      ? steps
      : [...steps, { id: `step:${seq}`, kind: 'note', state: NoteStates[state], step, text }],
  );
};

/**
 * Says what one failure of a CI step was, in a line.
 */
const failureText = (failure: CiFailure): string => {
  switch (failure.kind) {
    case 'error':
    case 'forced':
      return failure.message;
    case 'format':
      return `${failure.file} is not formatted`;
    case 'lint':
    case 'type':
      return `${failure.file}:${failure.line} ${failure.message}`;
    case 'spelling':
      return `${failure.file}:${failure.line} unknown word "${failure.word}"`;
    case 'test':
      return failure.expected === null || failure.received === null
        ? `${failure.name}: ${failure.message}`
        : `${failure.name}: expected ${failure.expected}, received ${failure.received}`;
  }
};

const withChecks = (chat: Chat, pullRequest: number, change: Partial<PullRequestChecks>): Chat => ({
  ...chat,
  pullRequests: new Map([
    ...chat.pullRequests,
    [
      pullRequest,
      {
        ...(chat.pullRequests.get(pullRequest) ?? { author: null, failures: [], state: null }),
        ...change,
      },
    ],
  ]),
});

/**
 * Tells a pull request's author how its CI came out, once a run.
 */
const judged = (chat: Chat, { author, checks, pullRequest }: EventOf<'pr.state'>): Chat => {
  const known = chat.pullRequests.get(pullRequest);

  const come = (state: 'failed' | 'passed', failures: readonly string[]): Chat =>
    known?.state === state
      ? chat
      : withEntry(withChecks(chat, pullRequest, { author, state }), author, {
          failures,
          kind: 'ci',
          pullRequest,
          state,
        });

  switch (checks) {
    case 'failing':
      return come('failed', known?.failures ?? []);
    case 'none':
      return withChecks(chat, pullRequest, { author });
    case 'passing':
      return come('passed', []);
    case 'pending':
      return withChecks(chat, pullRequest, { author, state: null });
  }
};

const told = (chat: Chat, { event, logAt }: TimedEvent): Chat => {
  switch (event.kind) {
    case 'agent.activity':
    case 'agent.finished':
    case 'agent.moved':
    case 'agent.said':
    case 'caption':
    case 'ci.job':
    case 'decision':
    case 'developer.joined':
    case 'developer.left':
    case 'fix.applied':
    case 'guard':
    case 'human.input':
    case 'issue.state':
    case 'ledger':
    case 'metrics':
    case 'node.rules':
    case 'node.state':
    case 'pr.stage':
    case 'review.posted':
    case 'rule.read':
    case 'run.finished':
    case 'run.paused':
    case 'run.started':
    case 'session.state':
    case 'thread.replied':
    case 'unattended':
      return chat;
    case 'agent.launched':
      return withAgent(chat, event.agentId, ({ model }) => ({
        issue: event.issue,
        model: model ?? event.model,
        pullRequest: event.pullRequest,
        task: event.description,
      }));
    case 'agent.progress':
      return withAgent(chat, event.agentId, () => ({ status: event.state }));
    case 'chat.answered':
      return updated(chat, event.developer, conversation => ({
        ...conversation,
        entries: conversation.entries.map(entry =>
          entry.kind === 'question' && entry.id === event.id
            ? { ...entry, answer: event.answer }
            : entry,
        ),
      }));
    case 'chat.message':
      return CiReport.test(event.text)
        ? chat
        : updated(chat, event.developer, conversation => ({
            ...conversation,
            entries: [
              ...conversation.entries,
              ...messageOf(readable(event.text), conversation.entries),
            ],
          }));
    case 'chat.plan':
      return withEntry(chat, event.developer, {
        id: event.id,
        issue: event.issue,
        kind: 'plan',
        lines: event.lines,
        revision: event.revision,
      });
    case 'chat.prompt':
      return updated(
        withEntry(chat, event.developer, { kind: 'prompt', text: event.text }),
        event.developer,
        conversation => ({ ...conversation, isYourMove: false, promptedAt: logAt }),
      );
    case 'chat.question':
      return withEntry(chat, event.developer, {
        answer: null,
        choices: event.choices ?? AllChoices,
        id: event.id,
        kind: 'question',
        prompt: readable(event.prompt),
      });
    case 'chat.tool':
      return called(chat, event);
    case 'chat.turn':
      return updated(chat, event.developer, conversation => ({
        ...conversation,
        isYourMove: event.state === 'yours',
      }));
    case 'check.run':
      return checked(chat, event, logAt);
    case 'ci.run':
      return event.state === 'started'
        ? withChecks(chat, event.pullRequest, { failures: [] })
        : chat;
    case 'ci.step': {
      if (event.state !== 'failed') {
        return chat;
      }
      const known = chat.pullRequests.get(event.pullRequest)?.failures ?? [];
      // The job that adds up the others names no file, and says nothing new after their failures.
      const raised = event.failures.filter(failure => known.length === 0 || 'file' in failure);
      return withChecks(chat, event.pullRequest, {
        failures: [...known, ...raised.map(failureText)],
      });
    }
    case 'code.written':
      return withSteps(chat, ownerOf(chat, event.agentId), steps => changeFile(steps, event));
    case 'commit.run':
      return withSteps(chat, ownerOf(chat, event.agentId), steps => runCommit(steps, event));
    case 'finding.dismissed':
      return withSteps(chat, ownerOf(chat, event.agentId), steps =>
        steps.map(step =>
          step.kind === 'finding' && step.id === event.id
            ? { ...step, fixedBy: 'dismissed' }
            : step,
        ),
      );
    case 'finding.fixed':
      return withSteps(chat, ownerOf(chat, event.agentId), steps =>
        steps.map(step =>
          step.kind === 'finding' && step.id === event.id
            ? { ...step, fix: event.fix ?? null, fixedBy: event.by }
            : step,
        ),
      );
    case 'finding.raised':
      return withSteps(chat, ownerOf(chat, event.agentId), steps =>
        withStep(steps, {
          check: null,
          file: event.file,
          fix: null,
          fixedBy: null,
          id: event.id,
          isJudged: event.by === 'judge',
          kind: 'finding',
          line: event.line,
          message: event.message,
          notice: openNotice(steps, event.stage),
          raisedAt: logAt,
          stage: event.stage,
          tool: event.tool,
        }),
      );
    case 'gate.advised':
      return withSteps(chat, ownerOf(chat, event.agentId), steps => adviseWrite(steps, event));
    case 'gate.held':
      return withSteps(chat, ownerOf(chat, event.agentId), steps =>
        holdWrite(steps, {
          file: event.file,
          id: `hold:${event.seq}`,
          rules: event.rules,
          text: event.text,
        }),
      );
    case 'gate.released':
      return withSteps(chat, ownerOf(chat, event.agentId), steps => releaseWrite(steps, event));
    case 'judge.run': {
      const owner = ownerOf(chat, event.agentId);
      return owner === null
        ? chat
        : updated(chat, owner.login, conversation => ({
            ...conversation,
            judges: new Map(
              event.state === 'started'
                ? [
                    ...conversation.judges,
                    [event.id, { file: event.file, rules: event.rules, startedAt: logAt }],
                  ]
                : [...conversation.judges].filter(([id]) => id !== event.id),
            ),
          }));
    }
    case 'node.ended':
      return endNode(chat, event, logAt);
    case 'node.started':
      return startNode(chat, event, logAt);
    case 'node.step':
      return stepped(chat, event);
    case 'owed.changed':
      return updated(chat, event.developer, conversation => ({
        ...conversation,
        owed: { ...conversation.owed, [event.what]: { files: event.files, now: event.now } },
      }));
    case 'pr.state':
      return judged(chat, event);
    case 'prose.deferred':
      return withSteps(chat, ownerOf(chat, event.agentId), steps => [
        ...steps,
        { id: event.id, kind: 'deferred', text: event.text },
      ]);
    case 'stop.run':
      return withSteps(chat, ownerOf(chat, event.agentId), steps => runStop(steps, event));
  }
};

/**
 * Brings the conversations level with a run's events, from where they last stood.
 */
export const foldChat = (chat: Chat, events: readonly TimedEvent[]): Chat =>
  events.length === chat.count
    ? chat
    : { ...events.slice(chat.count).reduce(told, chat), count: events.length };

/**
 * Returns the plans the developer is reading now: the ones proposed since they last typed whose
 * planning skill, which shares the plan's id, has not gone on without them. A plan read from a live
 * session's message shares no skill's id, and waits while the turn is the developer's.
 */
export const plansInReview = ({ entries, isYourMove }: Conversation): readonly ProposedPlan[] => {
  const waits = (plan: ProposedPlan): boolean => {
    const skill = entries.find(entry => entry.kind === 'skill' && entry.id === plan.id);
    return skill === undefined
      ? isYourMove && !entries.slice(entries.indexOf(plan)).some(({ kind }) => kind === 'work')
      : 'endedAt' in skill && skill.endedAt === null;
  };
  return entries
    .slice(entries.findLastIndex(({ kind }) => kind === 'prompt') + 1)
    .filter((entry): entry is ProposedPlan => entry.kind === 'plan' && waits(entry));
};

/**
 * Returns the questions still waiting on the developer, the one to answer first at the front.
 */
export const openQuestions = (conversation: Conversation): readonly OpenQuestion[] =>
  conversation.entries.filter(
    (entry): entry is OpenQuestion => entry.kind === 'question' && entry.answer === null,
  );
