import type { Segment } from './grid.ts';
import type { Line } from './lines.ts';
import type { Conversation } from '../entry/conversation.ts';
import type { AgentWork } from '../entry/work.ts';

import { openFindings, openHold } from '../entry/work.ts';
import { baseName, plural } from '../words.ts';

import { segmentsWidth } from './chrome.ts';
import { clip, fit, width } from './grid.ts';
import { Faint, Plain } from './lines.ts';
import { GuardMarks, KindMarks } from './marks.ts';
import { Palette, span } from './theme.ts';
import { callText } from './transcript.ts';

/**
 * Defines the columns each part of a row takes: an agent's name, its pull request or issue, its
 * step and its time.
 */
type Columns = { clock: number; isNarrow: boolean; name: number; place: number; step: number };

/**
 * Defines the narrowest list that says in full where each agent works. Below it a row keeps its
 * room for the step.
 */
const WideSize = 80;

const columnsOf = (size: number): Columns => {
  const isNarrow = size < WideSize;
  const taken = isNarrow ? { clock: 6, name: 23, place: 5 } : { clock: 8, name: 25, place: 10 };
  return { ...taken, isNarrow, step: size - 2 - taken.clock - taken.name - taken.place };
};

const placeOf = ({ issue, pullRequest }: AgentWork, isNarrow: boolean): string => {
  const number = pullRequest ?? issue;
  return number === null
    ? ''
    : isNarrow
      ? `#${number}`
      : `${pullRequest === null ? 'issue' : 'PR'} #${number}`;
};

/**
 * Says what an agent is on right now, and whether something holds it.
 */
const currentStep = (
  agent: AgentWork,
  running: readonly AgentWork[],
  isNarrow: boolean,
): { isHeld: boolean; text: string } => {
  const hold = openHold(agent.steps);
  if (hold !== undefined) {
    const left = hold.rules.filter(({ isRead }) => !isRead).length;
    return {
      isHeld: true,
      text: `WRITE GATE holds ${baseName(hold.file)}, ${
        left === 0 ? 'rules read' : `reading ${plural(left, 'rule')}`
      }`,
    };
  }
  const finding = openFindings(agent.steps).findLast(({ isJudged }) => !isJudged);
  if (finding !== undefined) {
    return {
      isHeld: true,
      text: [
        `fixing the ${finding.tool ?? finding.check ?? 'check'} finding`,
        ...(finding.file === null ? [] : [baseName(finding.file)]),
      ].join(' in '),
    };
  }
  const call = agent.steps.findLast(step => step.kind === 'call' && step.state === 'running');
  if (call?.kind === 'call') {
    return { isHeld: false, text: callText(call) };
  }
  const commit = agent.steps.findLast(step => step.kind === 'commit' && step.state === 'running');
  if (commit?.kind === 'commit') {
    return { isHeld: false, text: `committing ${plural(commit.files.length, 'file')}` };
  }
  const launched = running.filter(({ parent }) => parent === agent.id).map(({ type }) => type);
  if (launched.length > 0) {
    if (isNarrow) {
      return { isHeld: false, text: `waits for ${plural(launched.length, 'agent')}` };
    }
    return {
      isHeld: false,
      text: `waits for ${[...new Set(launched)]
        .map(type => {
          const count = launched.filter(name => name === type).length;
          return count === 1 ? type : `${count} × ${type}`;
        })
        .join(' and ')}`,
    };
  }
  const note = agent.steps.findLast(step => step.kind === 'note');
  return {
    isHeld: false,
    text:
      [
        // An agent the session launched is named by its task in the conversation above.
        agent.parent === null
          ? ''
          : agent.task.replace(/ on #\d+$/, '').replace(isNarrow ? /^\w+: / : '', ''),
        (agent.parent !== null && note?.kind === 'note' ? note.text : agent.status) ?? '',
      ]
        .filter(part => part !== '')
        .join(' · ') || 'starting',
  };
};

/**
 * Orders the agents running so each stands under the one that launched it.
 */
const inOrder = (agents: readonly AgentWork[], parent: null | string = null): AgentWork[] =>
  agents
    .filter(agent =>
      parent === null
        ? agent.parent === null || !agents.some(({ id }) => id === agent.parent)
        : agent.parent === parent,
    )
    .flatMap(agent => [agent, ...inOrder(agents, agent.id)]);

/**
 * Tells what runs beside the agents and what has run up: the files the background judge is reading,
 * and what is owed before a commit. Neither shows while there is none.
 */
const besideLines = (
  { judges, owed: { 'doc-blocks': blocks, findings } }: Conversation,
  runClock: number,
  size: number,
  spinner: string,
): Line[] => {
  const runs = [...judges.values()];
  const since = runs
    .map(({ startedAt }) => startedAt)
    .sort((a, b) => a - b)
    .at(0);
  const files = runs.map(({ file }) => baseName(file)).join(', ');
  const columns = columnsOf(size);
  const waiting = [
    ...(findings.now === 0 ? [] : [`${plural(findings.now, 'finding')} of the rule judge`]),
    ...(blocks.now === 0 ? [] : [`${plural(blocks.now, 'doc block')}`]),
  ];
  return [
    ...(since === undefined
      ? []
      : [
          [
            { fg: Palette.amber, text: `${spinner} ` },
            { ...KindMarks.rule.style, text: `${KindMarks.rule.icon} ` },
            { ...Plain, text: fit('rule judge', columns.name - 2) },
            { ...Faint, text: fit(columns.isNarrow ? '' : 'behind', columns.place) },
            { ...Plain, text: fit(clip(`reads ${files}`, columns.step), columns.step) },
            { ...Faint, text: span(runClock - since).padStart(columns.clock) },
          ] satisfies Line,
        ]),
    ...(waiting.length === 0
      ? []
      : [
          [
            { ...GuardMarks.held.style, text: `${GuardMarks.held.icon} ` },
            { fg: Palette.amber, text: `owed before the commit: ${waiting.join(' · ')}` },
          ] satisfies Line,
        ]),
  ];
};

/**
 * Lists the agents a developer has running now, one to a line: who, on what, at which step and for
 * how long. With none running there is no list.
 *
 * @param {number} limit The most agents it names before it counts the rest.
 */
export const runningLines = (
  conversation: Conversation,
  {
    limit,
    runClock,
    size,
    spinner,
    stopped,
  }: {
    limit: number;
    runClock: number;
    size: number;
    spinner: string;
    stopped: null | string;
  },
): Line[] => {
  const running = inOrder(
    [...conversation.agents.values()].filter(({ endedAt }) => endedAt === null),
  );
  const beside = besideLines(conversation, runClock, size, spinner);
  if (running.length === 0 && beside.length === 0) {
    return [];
  }
  const since =
    conversation.promptedAt === null
      ? ''
      : ` ${span(runClock - conversation.promptedAt)} since you asked `;
  const title: Segment[] = [
    { ...Faint, text: '── ' },
    {
      bold: true,
      fg: Palette.amber,
      text:
        stopped === null
          ? running.length === 0
            ? 'in the background'
            : `${plural(running.length, 'agent')} running now`
          : `⏸ ${stopped}`,
    },
    { text: ' ' },
  ];
  const columns = columnsOf(size);
  const rows = Math.max(1, limit - beside.length);
  const shown = running.length > rows ? running.slice(0, rows - 1) : running;
  return [
    [
      ...title,
      { ...Faint, text: '─'.repeat(Math.max(0, size - segmentsWidth(title) - width(since) - 2)) },
      { ...Faint, text: `${since}──` },
    ],
    ...shown.map((agent): Line => {
      const { isHeld, text } = currentStep(agent, running, columns.isNarrow);
      const isNested = agent.parent !== null;
      return [
        { fg: Palette.amber, text: `${isHeld ? '⏸' : spinner} ` },
        {
          ...Faint,
          text: isNested ? '└ ' : '',
        },
        { ...KindMarks.agent.style, text: `${KindMarks.agent.icon} ` },
        {
          ...KindMarks.agent.style,
          bold: !isNested,
          text: fit(agent.type, columns.name - (isNested ? 4 : 2)),
        },
        { ...Plain, text: fit(placeOf(agent, columns.isNarrow), columns.place) },
        {
          ...(isHeld ? { fg: Palette.amber } : isNested ? Faint : Plain),
          text: fit(clip(text, columns.step), columns.step),
        },
        { ...Faint, text: span(runClock - agent.startedAt).padStart(columns.clock) },
      ];
    }),
    ...(shown.length === running.length
      ? []
      : [[{ ...Faint, text: `  +${running.length - shown.length} more` }] satisfies Line]),
    ...beside,
  ];
};
