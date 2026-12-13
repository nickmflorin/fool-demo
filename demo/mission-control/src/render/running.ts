import type { Segment } from './grid.ts';
import type { Line } from './lines.ts';
import type { Conversation } from '../entry/conversation.ts';
import type { AgentWork } from '../entry/work.ts';

import { openFindings, openHold } from '../entry/work.ts';
import { baseName, plural } from '../words.ts';

import { segmentsWidth } from './chrome.ts';
import { clip, fit, width } from './grid.ts';
import { Faint, Plain } from './lines.ts';
import { Palette, span } from './theme.ts';
import { callText } from './transcript.ts';

/**
 * Defines the columns the names of the agents running take, and their pull requests or issues.
 */
const NameColumns = 21;
const PlaceColumns = 10;

const placeOf = ({ issue, pullRequest }: AgentWork): string =>
  pullRequest === null ? (issue === null ? '' : `issue #${issue}`) : `PR #${pullRequest}`;

/**
 * Says what an agent is on right now, and whether something holds it.
 */
const currentStep = (agent: AgentWork): { isHeld: boolean; text: string } => {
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
  const finding = openFindings(agent.steps).at(-1);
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
  const note = agent.steps.findLast(step => step.kind === 'note');
  return {
    isHeld: false,
    text:
      [
        // An agent the session launched is named by its task in the conversation above.
        agent.parent === null ? '' : agent.task.replace(/ on #\d+$/, ''),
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
 * Lists the agents a developer has running now, one to a line: who, on what, at which step and for
 * how long. With none running there is no list.
 *
 * @param {number} limit The most agents it names before it counts the rest.
 */
export const runningLines = (
  { agents, promptedAt }: Conversation,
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
  const running = inOrder([...agents.values()].filter(({ endedAt }) => endedAt === null));
  if (running.length === 0) {
    return [];
  }
  const since = promptedAt === null ? '' : ` ${span(runClock - promptedAt)} since you asked `;
  const title: Segment[] = [
    { ...Faint, text: '── ' },
    {
      bold: true,
      fg: Palette.amber,
      text: stopped === null ? `${plural(running.length, 'agent')} running now` : `⏸ ${stopped}`,
    },
    { text: ' ' },
  ];
  const shown = running.length > limit ? running.slice(0, limit - 1) : running;
  return [
    [
      ...title,
      { ...Faint, text: '─'.repeat(Math.max(0, size - segmentsWidth(title) - width(since) - 2)) },
      { ...Faint, text: `${since}──` },
    ],
    ...shown.map((agent): Line => {
      const { isHeld, text } = currentStep(agent);
      const isNested = agent.parent !== null;
      const room = size - 2 - NameColumns - PlaceColumns - 8;
      return [
        { fg: Palette.amber, text: `${isHeld ? '⏸' : spinner} ` },
        {
          ...(isNested ? Faint : { ...Plain, bold: true }),
          text: fit(`${isNested ? '└ ' : ''}${agent.type}`, NameColumns),
        },
        { ...Plain, text: fit(placeOf(agent), PlaceColumns) },
        {
          ...(isHeld ? { fg: Palette.amber } : isNested ? Faint : Plain),
          text: fit(clip(text, room), room),
        },
        { ...Faint, text: span(runClock - agent.startedAt).padStart(8) },
      ];
    }),
    ...(shown.length === running.length
      ? []
      : [[{ ...Faint, text: `  +${running.length - shown.length} more` }] satisfies Line]),
  ];
};
