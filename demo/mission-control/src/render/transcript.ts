import type { ChatEntry, Conversation } from '../entry/conversation.ts';
import type { AgentWork, FixedBy, StepOf, WorkStep } from '../entry/work.ts';
import type { CodeStage } from '../events.ts';
import type { Segment, Style } from './grid.ts';
import type { Line } from './lines.ts';

import { baseName, plural, singularCounts } from '../words.ts';

import { segmentsWidth } from './chrome.ts';
import { clip, width } from './grid.ts';
import { Faint, inline, Plain, wrapLine } from './lines.ts';
import { Palette, span } from './theme.ts';

const Strong: Style = { ...Plain, bold: true };
const Held: Style = { bold: true, fg: Palette.amber };
const Failed: Style = { bold: true, fg: Palette.red };
const Passed: Style = { fg: Palette.green };

/**
 * Defines how many of its last steps work under way shows, the first that leaves the conversation
 * since that work began on screen.
 */
const RecentSteps = [40, 26, 18, 12, 9, 7, 5, 4, 3] as const;

/**
 * Defines what a conversation's lines are laid out in.
 */
export interface TranscriptFrame {
  /**
   * The rows there are for it.
   */
  room: number;
  size: number;
  spinner: string;
}

/**
 * Lays out a message's own lines, each wrapped under its text, so a numbered plan keeps its shape.
 */
const messageLines = (text: string, size: number): Line[] =>
  text.split('\n').flatMap((line, index) => {
    const heading = /^#{1,6}\s+(.+)$/.exec(line)?.at(1);
    const mark = /^\s*(?:(?:\d+\.|[-•*])\s+)?/.exec(line)?.at(0) ?? '';
    const lead: Segment = { ...Plain, text: `${index === 0 ? '⏺' : ' '} ${mark}` };
    return wrapLine(
      lead,
      heading === undefined
        ? inline(line.slice(mark.length), Plain)
        : [{ ...Strong, text: heading.replaceAll(/[`*]/g, '') }],
      size,
    );
  });

/**
 * Names what a call was on: a file by its name alone, and anything else as it was given.
 */
export const callText = ({ detail, tool }: StepOf<'call'>): string =>
  `${tool}(${/^\S*\/\S+$/.test(detail) ? baseName(detail) : detail})`;

/**
 * Defines what each moment's checks say where a finding is left for the agent, in the hooks' words.
 * Only the formatter runs after a write, and it rewrites what it finds.
 */
const HoldWords = {
  'after-write': 'check-runner rewrote',
  ci: 'CI fails on',
  commit: 'check-runner (at-commit) refuses the commit on',
  push: 'check-runner (at-push) refuses the push on',
  stop: 'check-runner (at-stop) holds the turn on',
  'write-gate': 'WRITE GATE: this write is held on',
} as const satisfies Record<CodeStage, string>;

/**
 * Defines what each moment's checks say where they fixed the files themselves.
 */
const RewriteWords = {
  'after-write': 'check-runner rewrote',
  ci: 'check-runner rewrote',
  commit: 'check-runner rewrote and re-staged',
  push: 'check-runner rewrote',
  stop: 'check-runner rewrote',
  'write-gate': 'check-runner rewrote',
} as const satisfies Record<CodeStage, string>;

type Notice = (typeof HoldWords | typeof RewriteWords)[CodeStage];

const FixedWords = {
  agent: 'fixed by the agent',
  autofix: 'fixed automatically',
  formatter: 'fixed by the formatter',
} as const satisfies Record<FixedBy, string>;

/**
 * Returns the words a hook opens its notice on a finding with, up to the count.
 */
const noticeOf = ({ fixedBy, stage }: StepOf<'finding'>): Notice => {
  switch (fixedBy) {
    case 'agent':
    case null:
      return HoldWords[stage];
    case 'autofix':
    case 'formatter':
      return RewriteWords[stage];
  }
};

/**
 * Lays out what one hook found at one moment as the one notice it prints, with a line to each
 * finding.
 */
const noticeLines = (
  notice: Notice,
  findings: readonly StepOf<'finding'>[],
  lead: string,
  size: number,
): Line[] => {
  const isOpen = findings.some(({ fixedBy }) => fixedBy === null);
  const { size: files } = new Set(findings.map(({ file }) => file));
  return [
    ...wrapLine(
      { ...(isOpen ? Failed : Held), text: `${lead}${isOpen ? '✗' : '▲'} ` },
      [
        {
          ...(isOpen ? Failed : Held),
          text: notice.includes(' rewrote')
            ? `${notice} ${files} file(s):`
            : `${notice} ${findings.length} finding(s).`,
        },
      ],
      size,
    ),
    ...findings.flatMap(({ file, fixedBy, line, message, tool }) =>
      wrapLine(
        { text: ' '.repeat(width(lead) + 2) },
        [
          {
            ...Plain,
            text: [
              tool,
              file === null ? null : `${baseName(file)}${line === null ? '' : `:${line}`}`,
            ]
              .filter(part => part !== null)
              .map(part => `${part} `)
              .join(''),
          },
          { ...Faint, text: message },
          fixedBy === null
            ? { ...Faint, text: ' · being fixed' }
            : { ...Passed, text: ` ✓ ${FixedWords[fixedBy]}` },
        ],
        size,
      ),
    ),
  ];
};

/**
 * Defines the most rules a held write names.
 */
const HeldRulesShown = 6;

const holdLines = (
  { file, isReleased, rules }: StepOf<'hold'>,
  lead: string,
  size: number,
): Line[] => {
  const under = ' '.repeat(width(lead) + 2);
  return [
    ...wrapLine(
      { ...Held, text: `${lead}⏸ ` },
      [
        { ...Held, text: 'WRITE GATE:' },
        { ...Plain, text: ` this write to ${file} is held on ` },
        { ...Held, text: `${rules.length} rule(s)` },
      ],
      size,
    ),
    ...wrapLine(
      { text: under },
      [
        { ...Faint, text: 'read first: ' },
        ...rules
          .slice(0, HeldRulesShown)
          .flatMap(({ isRead, title }, index): Segment[] => [
            ...(index === 0 ? [] : [{ ...Faint, text: ' · ' }]),
            isRead ? { ...Passed, text: `✓ ${title}` } : { ...Plain, text: title },
          ]),
        ...(rules.length > HeldRulesShown
          ? [{ ...Faint, text: ` · +${rules.length - HeldRulesShown} more` }]
          : []),
        ...(isReleased ? [{ ...Faint, text: ' · write made again' }] : []),
      ],
      size,
    ),
  ];
};

const dimLines = (text: string, lead: string, size: number): Line[] =>
  wrapLine({ ...Faint, text: `${lead}✓ ` }, inline(text, Faint), size);

const callLines = (
  step: StepOf<'call'>,
  lead: string,
  { size, spinner }: TranscriptFrame,
): Line[] => {
  const name: Segment = { ...Plain, text: callText(step) };
  const result = step.result === null ? '' : ` · ${step.result}`;
  switch (step.state) {
    case 'done':
      return dimLines(`${callText(step)}${result}`, lead, size);
    case 'failed':
      return wrapLine(
        { ...Failed, text: `${lead}✗ ` },
        [name, { fg: Palette.red, text: result }],
        size,
      );
    case 'running':
      return wrapLine(
        { fg: Palette.amber, text: `${lead}${spinner} ` },
        [name, { ...Faint, text: result }],
        size,
      );
  }
};

/**
 * Lays out one step after `lead`, which puts it under the agent it belongs to. Ordinary steps are
 * dim, so what held or failed stands out.
 */
const stepLines = (
  step: WorkStep,
  lead: string,
  agents: Conversation['agents'],
  frame: TranscriptFrame,
): Line[] => {
  const dim = (text: string): Line[] => dimLines(text, lead, frame.size);

  switch (step.kind) {
    case 'agent': {
      const agent = agents.get(step.agent);
      return agent === undefined || agent.endedAt === null
        ? []
        : dim(
            [agent.task, agent.summary, span(agent.endedAt - agent.startedAt)]
              .filter(part => part !== null && part !== '')
              .join(' · '),
          );
    }
    case 'call':
      return callLines(step, lead, frame);
    case 'checks':
      return dim(`checks passed: ${step.checks.join(', ')}`);
    case 'finding':
      return noticeLines(noticeOf(step), [step], lead, frame.size);
    case 'hold':
      return holdLines(step, lead, frame.size);
    case 'note':
      return step.state === 'failed'
        ? wrapLine({ ...Failed, text: `${lead}✗ ` }, inline(step.text, Plain), frame.size)
        : dim(singularCounts(step.text));
    case 'rules':
      return dim(`read ${plural(step.titles.length, 'rule')}: ${step.titles.join(' · ')}`);
  }
};

/**
 * Lays out steps in order, with the findings one run of a hook raised as one notice.
 */
const stepsLines = (
  steps: readonly WorkStep[],
  lead: string,
  agents: Conversation['agents'],
  frame: TranscriptFrame,
): Line[] =>
  steps
    .reduce<(readonly WorkStep[])[]>((groups, step) => {
      const group = groups.at(-1) ?? [];
      const last = group.at(-1);
      return last?.kind === 'finding' &&
        step.kind === 'finding' &&
        last.raisedAt === step.raisedAt &&
        noticeOf(last) === noticeOf(step)
        ? [...groups.slice(0, -1), [...group, step]]
        : [...groups, [step]];
    }, [])
    .flatMap(group => {
      const findings = group.filter(step => step.kind === 'finding');
      const first = findings.at(0);
      return first === undefined
        ? group.flatMap(step => stepLines(step, lead, agents, frame))
        : noticeLines(noticeOf(first), findings, lead, frame.size);
    });

/**
 * Says how an agent's work went, beside what it reported.
 */
const tallyOf = ({ endedAt, startedAt, steps }: AgentWork): string => {
  const held = steps.filter(({ kind }) => kind === 'hold').length;
  const found = steps.filter(({ kind }) => kind === 'finding').length;
  return [
    ...(steps.length === 0 ? [] : [plural(steps.length, 'step')]),
    ...(held === 0 ? [] : [`${plural(held, 'write')} held`]),
    ...(found === 0 ? [] : [`${plural(found, 'finding')} fixed`]),
    ...(endedAt === null ? [] : [span(endedAt - startedAt)]),
  ].join(' · ');
};

const recentLines = (
  steps: readonly WorkStep[],
  limit: number,
  agents: Conversation['agents'],
  frame: TranscriptFrame,
): Line[] => {
  const hidden = Math.max(0, steps.length - limit);
  const lines: Line[] = [
    ...(hidden === 0
      ? []
      : [[{ ...Faint, text: `     +${plural(hidden, 'earlier step')}` }] satisfies Line]),
    ...stepsLines(steps.slice(hidden), '     ', agents, frame),
  ];
  // The mark takes the place of the first line's indent.
  return lines.map((line, index) =>
    index === 0
      ? [
          { ...Faint, text: '  ⎿  ' },
          ...line.map((part, at) => (at === 0 ? { ...part, text: part.text.slice(5) } : part)),
        ]
      : line,
  );
};

const ProblemsFixed = / · \d+ problems? fixed/;

const agentLines = (
  agent: AgentWork,
  limit: number,
  { agents }: Conversation,
  frame: TranscriptFrame,
): Line[] => {
  const name: Line = [
    { ...Strong, text: 'Agent' },
    { ...Plain, text: `(${agent.type}) ` },
  ];
  switch (agent.state) {
    case 'done':
    case 'failed': {
      const isDone = agent.state === 'done';
      // The findings fixed are in the tally, under the count of the steps that fixed them.
      const summary = singularCounts(agent.summary ?? agent.state).replace(ProblemsFixed, '');
      const tail: Line = [
        { ...(isDone ? Plain : Failed), text: ` · ${clip(summary, Math.floor(frame.size / 3))}` },
        { ...Faint, text: ` (${tallyOf(agent)})` },
      ];
      const room = frame.size - 2 - segmentsWidth(name) - segmentsWidth(tail);
      const task = width(agent.task) > room ? agent.task.replace(/:.*$/, '') : agent.task;
      return wrapLine(
        { fg: isDone ? Palette.green : Palette.red, text: '⏺ ' },
        [...name, { ...Faint, text: task }, ...tail],
        frame.size,
      );
    }
    case 'running': {
      const launched = agent.steps.flatMap(step =>
        step.kind === 'agent' ? (agents.get(step.agent) ?? []) : [],
      );
      const running = launched.filter(({ endedAt }) => endedAt === null).length;
      const steps = recentLines(
        agent.steps.filter(
          step => step.kind !== 'agent' || agents.get(step.agent)?.endedAt !== null,
        ),
        limit,
        agents,
        frame,
      );
      return [
        ...wrapLine(
          { fg: Palette.amber, text: '⏺ ' },
          [...name, { ...Plain, text: agent.task }],
          frame.size,
        ),
        ...(steps.length === 0 && running === 0
          ? [[{ ...Faint, text: `  ⎿  ${agent.status ?? 'starting'}` }] satisfies Line]
          : steps),
        ...(running === 0
          ? []
          : [
              [
                { fg: Palette.amber, text: `     ${frame.spinner} ` },
                {
                  ...Plain,
                  text:
                    `${plural(running, 'agent')} at work` +
                    (running === launched.length ? '' : `, ${launched.length - running} back`),
                },
              ] satisfies Line,
            ]),
      ];
    }
  }
};

/**
 * Sums up steps the conversation has moved on from, by what they did.
 */
const workSummary = (steps: readonly WorkStep[]): string => {
  const calls = steps.filter(step => step.kind === 'call');

  const count = (...tools: readonly string[]): number =>
    calls.filter(({ tool }) => tools.includes(tool)).length;

  const read = count('Read');
  const written = count('Edit', 'Write');
  const ran = count('Bash');
  const other = calls.length - read - written - ran;
  const rules = steps.reduce(
    (sum, step) => sum + (step.kind === 'rules' ? step.titles.length : 0),
    0,
  );
  return [
    ...(read === 0 ? [] : [`read ${plural(read, 'file')}`]),
    ...(rules === 0 ? [] : [`read ${plural(rules, 'rule')}`]),
    ...(written === 0 ? [] : [`made ${plural(written, 'edit')}`]),
    ...(ran === 0 ? [] : [`ran ${plural(ran, 'command')}`]),
    ...(other === 0 ? [] : [plural(other, 'other call')]),
  ].join(', ');
};

/**
 * Defines the most steps the session's own work keeps in full once the conversation moves on.
 */
const KeptSteps = 3;

const workLines = (
  steps: readonly WorkStep[],
  isCurrent: boolean,
  limit: number,
  { agents }: Conversation,
  frame: TranscriptFrame,
): Line[] => {
  const each = (shown: readonly WorkStep[]): Line[] => stepsLines(shown, '', agents, frame);

  if (isCurrent) {
    const hidden = Math.max(0, steps.length - limit);
    return [
      ...(hidden === 0
        ? []
        : [[{ ...Faint, text: `  +${plural(hidden, 'earlier step')}` }] satisfies Line]),
      ...each(steps.slice(hidden)),
    ];
  }
  if (steps.length <= KeptSteps) {
    return each(steps);
  }

  const isTold = (step: WorkStep): boolean =>
    step.kind === 'hold' ||
    step.kind === 'finding' ||
    step.kind === 'note' ||
    (step.kind === 'call' && step.state !== 'done');

  const summary = workSummary(steps.filter(step => !isTold(step)));
  return [
    ...(summary === ''
      ? []
      : wrapLine({ ...Faint, text: '✓ ' }, [{ ...Faint, text: summary }], frame.size)),
    ...each(steps.filter(isTold)),
  ];
};

const ciLines = (
  { failures, pullRequest, state }: Extract<ChatEntry, { kind: 'ci' }>,
  size: number,
): Line[] => {
  switch (state) {
    case 'failed':
      return [
        [
          { ...Failed, text: '✗ ' },
          { ...Failed, text: `CI failed on #${pullRequest}` },
        ],
        ...failures.flatMap(failure =>
          wrapLine({ ...Faint, text: '  ⎿  ' }, [{ ...Plain, text: failure }], size),
        ),
      ];
    case 'passed':
      return [
        [
          { ...Passed, text: '✓ ' },
          { ...Passed, text: `CI passed on #${pullRequest}` },
        ],
      ];
  }
};

const skillLines = (
  { detail, endedAt, name, startedAt, state, summary }: Extract<ChatEntry, { kind: 'skill' }>,
  size: number,
): Line[] =>
  wrapLine(
    { fg: { done: Palette.green, failed: Palette.red, running: Palette.amber }[state], text: '⏺ ' },
    [
      { ...Strong, text: 'Skill' },
      { ...Plain, text: `(${name})` },
      { ...Faint, text: detail === null ? '' : ` ${detail}` },
      { ...Plain, text: summary === null ? '' : ` · ${singularCounts(summary)}` },
      { ...Faint, text: endedAt === null ? '' : ` (${span(endedAt - startedAt)})` },
    ].filter(({ text }) => text !== ''),
    size,
  );

const entryLines = (
  entry: ChatEntry,
  conversation: Conversation,
  isLast: boolean,
  limit: number,
  frame: TranscriptFrame,
): Line[] => {
  switch (entry.kind) {
    case 'agent': {
      const agent = conversation.agents.get(entry.id);
      return agent === undefined ? [] : agentLines(agent, limit, conversation, frame);
    }
    case 'ci':
      return ciLines(entry, frame.size);
    case 'message':
      return messageLines(entry.text, frame.size);
    case 'prompt':
      return wrapLine({ ...Faint, text: '> ' }, [{ ...Strong, text: entry.text }], frame.size);
    case 'question':
      // A question still open is asked above the input, where it cannot scroll away.
      return entry.answer === null
        ? []
        : [
            ...wrapLine({ fg: Palette.amber, text: '⏸ ' }, inline(entry.prompt, Plain), frame.size),
            ...wrapLine({ ...Faint, text: '  ⎿  ' }, inline(entry.answer, Strong), frame.size),
          ];
    case 'skill':
      return skillLines(entry, frame.size);
    case 'work':
      return workLines(
        conversation.steps.slice(entry.from, entry.to),
        isLast && !conversation.isYourMove,
        limit,
        conversation,
        frame,
      );
  }
};

const isRunning = (entry: ChatEntry, { agents }: Conversation): boolean =>
  entry.kind === 'agent' && agents.get(entry.id)?.endedAt === null;

const isSaid = (entry: ChatEntry): boolean => {
  switch (entry.kind) {
    case 'agent':
    case 'ci':
    case 'skill':
    case 'work':
      return false;
    case 'message':
    case 'prompt':
    case 'question':
      return true;
  }
};

/**
 * Defines a conversation laid out: its lines, and where the last prompt in it starts.
 */
export interface Transcript {
  lines: readonly Line[];
  promptAt: null | number;
}

/**
 * Lays out a conversation as Claude Code prints one. What was said stands apart on blank lines,
 * work that is over takes one line, and work under way shows as many of its last steps as leave the
 * conversation since it began on screen.
 */
export const transcriptOf = (conversation: Conversation, frame: TranscriptFrame): Transcript => {
  const height = (blocks: readonly (readonly Line[])[]): number =>
    blocks.reduce((sum, block) => sum + block.length, 0);

  const layOut = (limit: number): readonly (readonly Line[])[] =>
    conversation.entries.map((entry, index) => {
      const lines = entryLines(
        entry,
        conversation,
        index === conversation.entries.length - 1,
        limit,
        frame,
      );
      const before = index === 0 ? undefined : conversation.entries.at(index - 1);
      const isApart =
        before === undefined ||
        isSaid(entry) ||
        isSaid(before) ||
        isRunning(entry, conversation) ||
        isRunning(before, conversation);
      return lines.length === 0 ? [] : isApart ? [[], ...lines] : lines;
    });

  const lastSaid = conversation.entries.findLastIndex(isSaid);
  const firstRunning = conversation.entries.findIndex(entry => isRunning(entry, conversation));
  const liveFrom = Math.max(0, firstRunning < 0 ? lastSaid : Math.min(firstRunning, lastSaid));
  const least = RecentSteps[RecentSteps.length - 1];
  const limit = RecentSteps.find(
    steps => steps === least || height(layOut(steps).slice(liveFrom)) <= frame.room,
  );
  const blocks = layOut(limit ?? least);
  const prompt = conversation.entries.findLastIndex(({ kind }) => kind === 'prompt');
  return {
    lines: blocks.flat(),
    promptAt: prompt < 0 ? null : height(blocks.slice(0, prompt)) + 1,
  };
};
