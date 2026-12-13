import type { GuardMark } from './marks.ts';
import type { ChatEntry, Conversation, ProposedPlan } from '../entry/conversation.ts';
import type { AgentWork, FixedBy, StepOf, WorkStep, WriteChange } from '../entry/work.ts';
import type { CodeStage } from '../events.ts';
import type { Segment, Style } from './grid.ts';
import type { Line } from './lines.ts';

import { ToolName } from '../activity.ts';
import { plansInReview } from '../entry/conversation.ts';
import { stepsWithin } from '../entry/work.ts';
import { ruleCard } from '../rule-cards.ts';
import { baseName, plainResult, plural, singularCounts } from '../words.ts';

import { segmentsWidth } from './chrome.ts';
import { clip, width } from './grid.ts';
import { Faint, inline, Plain, wrapLine } from './lines.ts';
import { GuardMarks, KindMarks, markedName } from './marks.ts';
import { DeveloperColors, Palette, span } from './theme.ts';

const Strong: Style = { ...Plain, bold: true };
const Held: Style = { bold: true, fg: Palette.amber };
const Failed: Style = { bold: true, fg: Palette.red };
const Passed: Style = { fg: Palette.green };

/**
 * Defines how much of the work under way is told: its last steps, and how many of the last writes
 * and holds among them show the lines they changed and what the rules ask for.
 */
interface Depth {
  details: number;
  steps: number;
}

/**
 * Defines the depths to try, the first that leaves the conversation since that work began on
 * screen.
 */
const Depths = [
  { details: 40, steps: 40 },
  { details: 4, steps: 40 },
  { details: 2, steps: 40 },
  { details: 1, steps: 40 },
  { details: 1, steps: 26 },
  { details: 1, steps: 18 },
  { details: 0, steps: 12 },
  { details: 0, steps: 9 },
  { details: 0, steps: 7 },
  { details: 0, steps: 5 },
  { details: 0, steps: 4 },
  { details: 0, steps: 3 },
] as const satisfies readonly Depth[];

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
const messageLines = (text: string, mark: Segment, size: number): Line[] =>
  text.split('\n').flatMap((line, index) => {
    const heading = /^#{1,6}\s+(.+)$/.exec(line)?.at(1);
    const bullet = /^\s*(?:(?:\d+\.|[-•*])\s+)?/.exec(line)?.at(0) ?? '';
    const lead: Segment = index === 0 && bullet === '' ? mark : { ...Plain, text: `  ${bullet}` };
    return wrapLine(
      lead,
      heading === undefined
        ? inline(line.slice(bullet.length), Plain)
        : [{ ...Strong, text: heading.replaceAll(/[`*]/g, '') }],
      size,
    );
  });

const SessionId = /-?[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}-?/g;

/**
 * Names what a call was on: a file by its name alone, and anything else as it was given.
 */
export const callText = ({ detail, tool }: StepOf<'call'>): string =>
  `${tool}(${/^\S*\/\S+$/.test(detail) ? baseName(detail).replaceAll(SessionId, '') : detail})`;

/**
 * Defines what each moment's checks say where a finding is left for the agent, in the hooks' words,
 * or nothing where the hook says it in a notice of its own. Only the formatter runs after a write,
 * and it rewrites what it finds.
 */
const HoldWords = {
  'after-write': 'check-runner rewrote',
  ci: 'CI fails on',
  commit: null,
  push: null,
  stop: null,
  'write-gate': 'WRITE GATE: this write is held on',
} as const satisfies Record<CodeStage, null | string>;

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

const FindingMarks = {
  agent: 'fixed',
  autofix: 'fixed',
  dismissed: 'clean',
  formatter: 'fixed',
  open: 'finding',
} as const satisfies Record<'open' | FixedBy, GuardMark>;

const FixedWords = {
  agent: 'fixed by the agent',
  autofix: 'fixed automatically',
  dismissed: 'dismissed',
  formatter: 'fixed by the formatter',
} as const satisfies Record<FixedBy, string>;

/**
 * Returns the words a hook opens its notice on a finding with, up to the count, or null where only
 * the hook's own notice may say them.
 */
const noticeOf = ({ fixedBy, stage }: StepOf<'finding'>): Notice => {
  switch (fixedBy) {
    case 'agent':
    case 'dismissed':
    case null:
      return HoldWords[stage];
    case 'autofix':
    case 'formatter':
      return RewriteWords[stage];
  }
};

const withMark = (mark: GuardMark, lead: string): Segment => ({
  ...GuardMarks[mark].style,
  text: `${lead}${GuardMarks[mark].icon} `,
});

/**
 * Lays out one finding: where it is, what is wrong, and who settled it.
 */
const findingLines = (
  { file, fix, fixedBy, isJudged, line, message, notice, tool }: StepOf<'finding'>,
  lead: string,
  size: number,
): Line[] =>
  wrapLine(
    withMark(FindingMarks[fixedBy ?? 'open'], lead),
    [
      {
        ...Plain,
        text: [
          isJudged ? 'rule judge' : tool && ToolName[tool].replace(/^the /, ''),
          file === null ? null : `${baseName(file)}${line === null ? '' : `:${line}`}`,
        ]
          .filter(part => part !== null)
          .map(part => `${part} `)
          .join(''),
      },
      ...inline(message, Faint),
      fixedBy === null
        ? {
            ...Faint,
            text: isJudged && notice === null ? ' · found in the background' : ' · being fixed',
          }
        : { ...GuardMarks[FindingMarks[fixedBy]].style, text: ` · ${fix ?? FixedWords[fixedBy]}` },
    ],
    size,
  );

const under = (lead: string): string => ' '.repeat(width(lead) + 2);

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
  const { size: files } = new Set(findings.map(({ file }) => file));
  return [
    ...(notice === null
      ? []
      : notice.includes(' rewrote')
        ? wrapLine(
            withMark('fixed', lead),
            [{ ...Passed, text: `${notice} ${files} file(s):` }],
            size,
          )
        : wrapLine(
            withMark('held', lead),
            [{ ...Held, text: `${notice} ${findings.length} finding(s).` }],
            size,
          )),
    ...findings.flatMap(finding =>
      findingLines(finding, notice === null ? lead : under(lead), size),
    ),
  ];
};

/**
 * Defines the rows a plan leaves free for the prompt it answers, held at the top, and the blank
 * line before it.
 */
const PlanMargin = 3;

const cutShort = (lead: Segment, body: readonly Segment[], size: number): Line[] => {
  const [first = [], ...rest] = wrapLine(lead, body, size - 2);
  return [rest.length === 0 ? first : [...first, { ...Faint, text: ' …' }]];
};

/**
 * Lays out a plan under its first line, with the lines its last revision changed marked and each
 * agent it hands work to named as one. Where it is taller than its room, each line it did not
 * change takes one row, and then only the changes, the agents and the closing line are left. A plan
 * revised since takes a line.
 */
const planLines = (
  { issue, lines, revision }: ProposedPlan,
  isLatest: boolean,
  mark: Segment,
  { room, size }: TranscriptFrame,
): Line[] => {
  if (!isLatest) {
    return [
      [mark, { ...Strong, text: `Plan for #${issue}` }, { ...Faint, text: ' · revised below' }],
    ];
  }
  const cast = lines.findIndex(({ text }) => text === 'Agents');

  const layOut = (wrap: typeof wrapLine, isKept: (index: number) => boolean): Line[] =>
    lines.flatMap(({ isChanged, text }, index) => {
      if (index === 0) {
        return wrapLine(
          mark,
          [{ ...Strong, text }, ...(revision === 0 ? [] : [{ ...Passed, text: ' · revised' }])],
          size,
        );
      }
      const bullet = /^\s*(?:(?:\d+\.|[-•*])\s+)?/.exec(text)?.at(0) ?? '';
      const section = /^#{1,6}\s+(.+)$/.exec(text)?.at(1);
      const said = section ?? text.slice(bullet.length);
      if (isChanged) {
        return wrapLine({ ...Passed, bold: true, text: `+ ${bullet}` }, inline(said, Passed), size);
      }
      if (!isKept(index)) {
        return [];
      }
      const agent =
        cast >= 0 && index > cast && bullet !== '' ? /^[\w-]+/.exec(said)?.at(0) : undefined;
      const isHeading =
        section !== undefined ||
        (/^[A-Z]\w*( [A-Z]\w*)*$/.test(text) &&
          lines.at(index + 1)?.text.startsWith('- ') === true);
      return wrap(
        { ...Plain, text: `  ${bullet}` },
        agent === undefined
          ? inline(said, isHeading ? Strong : Plain)
          : [...markedName('agent', agent), ...inline(said.slice(agent.length), Plain)],
        size,
      );
    });
  return (
    [layOut(wrapLine, () => true), layOut(cutShort, () => true)].find(
      laid => laid.length <= room - PlanMargin,
    ) ?? layOut(cutShort, index => index >= cast)
  );
};

/**
 * Defines the most requirements of a rule that a held write shows.
 */
const RequirementsShown = 3;

/**
 * Lays out what one of the rules a write is held on asks for, in its card's own words: the one to
 * read next, or the first once all are read.
 */
const requirementLines = ({ rules }: StepOf<'hold'>, lead: string, size: number): Line[] => {
  const card = [...rules.filter(({ isRead }) => !isRead), ...rules.filter(({ isRead }) => isRead)]
    .map(({ id }) => ruleCard(id))
    .find(found => found !== undefined && found.bullets.length > 0);
  return card === undefined
    ? []
    : [
        [{ ...Faint, text: `${under(lead)}⎿  ` }, ...markedName('rule', card.title)],
        ...card.bullets
          .slice(0, RequirementsShown)
          .flatMap(bullet =>
            wrapLine({ ...Faint, text: `${under(lead)}   • ` }, [{ ...Plain, text: bullet }], size),
          ),
      ];
};

/**
 * Defines the most rules a held write names.
 */
const HeldRulesShown = 6;

const holdLines = (
  { cards, count, file, isReleased, rules }: StepOf<'hold'>,
  lead: string,
  size: number,
): Line[] => [
  ...wrapLine(
    withMark('held', lead),
    [
      { ...Held, text: 'WRITE GATE:' },
      { ...Plain, text: ` this write to ${file} is held on ` },
      { ...Held, text: `${count} rule(s)` },
    ],
    size,
  ),
  ...wrapLine(
    { text: under(lead) },
    [
      ...rules.slice(0, HeldRulesShown).flatMap(({ isRead, title }, index): Segment[] => [
        ...(index === 0 ? [] : [{ ...Faint, text: '  ' }]),
        // Spaces that do not break keep a rule's mark, its name and its tick on one line.
        ...markedName('rule', title).map(part => ({
          ...part,
          text: part.text.replaceAll(' ', '\u00a0'),
        })),
        ...(isRead ? [{ ...Passed, text: '\u00a0✓' }] : []),
      ]),
      ...(count > Math.min(rules.length, HeldRulesShown)
        ? [
            {
              ...Faint,
              text: `  +${count - Math.min(rules.length, HeldRulesShown)} more`,
            },
          ]
        : []),
      ...(isReleased
        ? [
            {
              ...Faint,
              text:
                cards === null || cards === 0
                  ? ' · read, write made again'
                  : [
                      ` · ${plural(cards, 'card')} handed over`,
                      ...(count > cards ? [`${count - cards} read in full`] : []),
                      'write made again',
                    ].join(', '),
            },
          ]
        : []),
    ],
    size,
  ),
];

/**
 * Lays out what a held write's hook only advises, after what it is held on.
 */
const adviceLines = ({ advice }: StepOf<'hold'>, lead: string, size: number): Line[] =>
  advice.flatMap(({ text, titles }) =>
    wrapLine(
      { text: under(lead) },
      [
        // The line above names the file already, and how a scope works is the hook's to say.
        { ...Faint, text: text.replace(/(?<=attach on write) for .*|, and the units .*/s, '') },
        ...titles.flatMap((title): Segment[] => [
          { text: ' ' },
          { ...KindMarks.rule.style, text: KindMarks.rule.icon },
          { ...Faint, text: `\u00a0${title.replaceAll(' ', '\u00a0')}` },
        ]),
      ],
      size,
    ),
  );

const dimLines = (text: string, lead: string, size: number): Line[] =>
  wrapLine({ ...Faint, text: `${lead}✓ ` }, inline(text, Faint), size);

/**
 * Lays out what a write changed, as Claude Code prints it under the call.
 */
const changeLines = (
  { detail, tool }: StepOf<'call'>,
  { added, excerpt, removed }: WriteChange,
  lead: string,
  size: number,
): Line[] => [
  ...wrapLine(
    { ...Faint, text: `${under(lead)}⎿  ` },
    [
      {
        ...Faint,
        text:
          tool === 'Write' && removed === 0
            ? `Wrote ${plural(added, 'line')} to ${baseName(detail)}`
            : [
                `Updated ${baseName(detail)} with ${plural(added, 'addition')}`,
                plural(removed, 'removal'),
              ].join(' and '),
      },
    ],
    size,
  ),
  ...excerpt.map(
    (line): Line => [
      { text: `${under(lead)}   ` },
      {
        fg: line.startsWith('+')
          ? Palette.green
          : line.startsWith('-')
            ? Palette.red
            : Palette.muted,
        text: clip(line, size - width(under(lead)) - 3),
      },
    ],
  ),
];

/**
 * Lays out a commit: what its hook rewrote, the findings that refused it, and the hash it landed
 * as.
 */
const commitLines = (
  { checks, files, refusal, restaged, sha, state }: StepOf<'commit'>,
  findings: readonly StepOf<'finding'>[],
  lead: string,
  { size, spinner }: TranscriptFrame,
): Line[] => [
  ...(refusal === null ? [] : wrapLine(withMark('held', lead), [{ ...Held, text: refusal }], size)),
  ...findings.flatMap(finding => findingLines(finding, under(lead), size)),
  ...(restaged.length === 0
    ? []
    : wrapLine(
        withMark('fixed', lead),
        [
          {
            ...Passed,
            text: `check-runner rewrote and re-staged ${restaged.length} file(s): `,
          },
          { ...Faint, text: restaged.map(baseName).join(', ') },
        ],
        size,
      )),
  ...{
    done: () =>
      wrapLine(
        withMark('fixed', lead),
        [
          { ...Passed, bold: true, text: `Committed ${plural(files.length, 'file')}` },
          { ...Plain, text: sha === null ? '' : ` as ${sha}` },
          { ...Faint, text: checks.length === 0 ? '' : ` · ${checks.join(', ')} passed` },
        ],
        size,
      ),
    failed: () => [],
    running: () =>
      wrapLine(
        { fg: Palette.amber, text: `${lead}${spinner} ` },
        [
          { ...Plain, text: `Committing ${plural(files.length, 'file')}` },
          { ...Faint, text: checks.length === 0 ? '' : ` · ${checks.join(', ')} passed` },
        ],
        size,
      ),
  }[state](),
];

const callLines = (
  step: StepOf<'call'>,
  isDetailed: boolean,
  lead: string,
  { size, spinner }: TranscriptFrame,
): Line[] => {
  const name: Segment = { ...Plain, text: callText(step) };
  const result = step.result === null ? '' : ` · ${step.result}`;
  switch (step.state) {
    case 'done':
      return step.change === null
        ? dimLines(`${callText(step)}${result}`, lead, size)
        : isDetailed
          ? [
              ...wrapLine({ ...Faint, text: `${lead}✓ ` }, [name], size),
              ...changeLines(step, step.change, lead, size),
            ]
          : dimLines(
              `${callText(step)} · +${step.change.added} −${step.change.removed}`,
              lead,
              size,
            );
    case 'failed':
      return wrapLine(
        { ...Failed, text: `${lead}✗ ` },
        [name, { fg: Palette.red, text: result }],
        size,
      );
    case 'held':
      return wrapLine(withMark('held', lead), [name, { ...Held, text: result }], size);
    case 'running':
      return wrapLine(
        { fg: Palette.amber, text: `${lead}${spinner} ` },
        [name, { ...Faint, text: result }],
        size,
      );
  }
};

/**
 * Lays out an agent that another agent launched, by name: at work, or back with what it found.
 */
const launchedLines = (
  { endedAt, startedAt, summary, task, type }: AgentWork,
  lead: string,
  { size, spinner }: TranscriptFrame,
): Line[] =>
  wrapLine(
    endedAt === null
      ? { fg: Palette.amber, text: `${lead}${spinner} ` }
      : { ...Faint, text: `${lead}✓ ` },
    [
      ...markedName('agent', type, endedAt === null ? {} : Faint),
      {
        ...(endedAt === null ? Plain : Faint),
        text: [
          ` ${task}`,
          ...(summary === null ? [] : [summary]),
          ...(endedAt === null ? [] : [span(endedAt - startedAt)]),
        ].join(' · '),
      },
    ],
    size,
  );

/**
 * Lays out one step after `lead`, which puts it under the agent it belongs to. Ordinary steps are
 * dim, so what held or failed stands out.
 */
const stepLines = (
  step: WorkStep,
  isDetailed: boolean,
  lead: string,
  agents: Conversation['agents'],
  frame: TranscriptFrame,
): Line[] => {
  const dim = (text: string): Line[] => dimLines(text, lead, frame.size);

  switch (step.kind) {
    case 'agent': {
      const agent = agents.get(step.agent);
      return agent === undefined ? [] : launchedLines(agent, lead, frame);
    }
    case 'call':
      return callLines(step, isDetailed, lead, frame);
    case 'checks':
      return dim(`checks passed: ${step.checks.join(', ')}`);
    case 'commit':
      return commitLines(step, [], lead, frame);
    case 'deferred': {
      const [opener = '', ...rest] = step.text.split(':');
      return wrapLine(
        withMark('held', lead),
        [
          { ...Held, text: `${opener}:` },
          { ...Plain, text: rest.join(':') },
          { ...Faint, text: ' · left for the prose-writer' },
        ],
        frame.size,
      );
    }
    case 'finding':
      return step.isJudged
        ? findingLines(step, lead, frame.size)
        : noticeLines(noticeOf(step), [step], lead, frame.size);
    case 'hold':
      return [
        ...holdLines(step, lead, frame.size),
        ...(isDetailed ? requirementLines(step, lead, frame.size) : []),
        ...adviceLines(step, lead, frame.size),
      ];
    case 'note':
      return step.state === 'failed'
        ? wrapLine({ ...Failed, text: `${lead}✗ ` }, inline(step.text, Plain), frame.size)
        : dim(singularCounts(step.text));
    case 'rules':
      return wrapLine(
        { ...Faint, text: `${lead}✓ ` },
        [
          { ...Faint, text: `read ${plural(step.titles.length, 'rule')}:` },
          ...step.titles.flatMap((title): Segment[] => [
            { text: ' ' },
            { ...KindMarks.rule.style, text: KindMarks.rule.icon },
            { ...Faint, text: ` ${title}` },
          ]),
        ],
        frame.size,
      );
    case 'stop':
      return wrapLine(withMark('held', lead), [{ ...Held, text: step.text }], frame.size);
  }
};

/**
 * Lays out steps in order, with the findings one run of a hook raised as one notice: under the stop
 * or the commit that hands them back, or together where the log names neither.
 */
const stepsLines = (
  steps: readonly WorkStep[],
  details: number,
  lead: string,
  agents: Conversation['agents'],
  frame: TranscriptFrame,
): Line[] => {
  const notices = new Set(
    steps.filter(step => 'isSettled' in step || 'refusal' in step).map(({ id }) => id),
  );
  const detailed = new Set(
    steps
      .filter(step => 'isReleased' in step || ('change' in step && step.change !== null))
      .slice(-Math.max(1, details))
      .map(({ id }) => (details === 0 ? '' : id)),
  );

  const findingsOf = (notice: string): readonly StepOf<'finding'>[] => {
    const found = steps.filter(
      (step): step is StepOf<'finding'> => step.kind === 'finding' && step.notice === notice,
    );
    // A check that only counts what it found says nothing beside the findings themselves.
    const counts = found.map(({ file, message }) =>
      file === null ? Number(/: (\d+) to fix$/.exec(message)?.at(1) ?? 0) : 0,
    );
    const counted = counts.reduce((sum, count) => sum + count, 0);
    return found.filter(({ file }) => file !== null).length < counted
      ? found
      : found.filter((_finding, index) => counts.at(index) === 0);
  };
  return steps
    .filter(step => step.kind !== 'finding' || step.notice === null || !notices.has(step.notice))
    .reduce<(readonly WorkStep[])[]>((groups, step) => {
      const group = groups.at(-1) ?? [];
      const last = group.at(-1);
      return last?.kind === 'finding' &&
        step.kind === 'finding' &&
        !last.isJudged &&
        !step.isJudged &&
        last.raisedAt === step.raisedAt &&
        noticeOf(last) === noticeOf(step)
        ? [...groups.slice(0, -1), [...group, step]]
        : [...groups, [step]];
    }, [])
    .flatMap(group => {
      const findings = group.filter(step => step.kind === 'finding' && !step.isJudged);
      const first = findings.at(0);
      return first?.kind === 'finding'
        ? noticeLines(
            noticeOf(first),
            findings.filter(step => step.kind === 'finding'),
            lead,
            frame.size,
          )
        : group.flatMap(step =>
            step.kind === 'commit'
              ? commitLines(step, findingsOf(step.id), lead, frame)
              : [
                  ...stepLines(step, detailed.has(step.id), lead, agents, frame),
                  ...(step.kind === 'stop'
                    ? findingsOf(step.id).flatMap(finding =>
                        findingLines(finding, under(lead), frame.size),
                      )
                    : []),
                ],
          );
    });
};

/**
 * Says how an agent's work went, beside what it reported.
 */
const tallyOf = ({ endedAt, startedAt, steps }: AgentWork): string => {
  const held = steps.filter(({ kind }) => kind === 'hold').length;
  const marks = steps.flatMap(step =>
    step.kind === 'finding' ? [FindingMarks[step.fixedBy ?? 'open']] : [],
  );
  const found = (
    [
      ['fixed', 'fixed'],
      ['clean', 'dismissed'],
      ['finding', 'left open'],
    ] as const
  ).map(([mark, words]) => ({ count: marks.filter(each => each === mark).length, words }));
  return [
    ...(steps.length === 0 ? [] : [plural(steps.length, 'step')]),
    ...(held === 0 ? [] : [`${plural(held, 'write')} held`]),
    ...found.flatMap(({ count, words }) =>
      count === 0 ? [] : [`${plural(count, 'finding')} ${words}`],
    ),
    ...(endedAt === null ? [] : [span(endedAt - startedAt)]),
  ].join(' · ');
};

const recentLines = (
  steps: readonly WorkStep[],
  depth: Depth,
  agents: Conversation['agents'],
  frame: TranscriptFrame,
): Line[] => {
  const hidden = Math.max(0, steps.length - depth.steps);
  const lines: Line[] = [
    ...(hidden === 0
      ? []
      : [[{ ...Faint, text: `     +${plural(hidden, 'earlier step')}` }] satisfies Line]),
    ...stepsLines(steps.slice(hidden), depth.details, '     ', agents, frame),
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
  depth: Depth,
  { agents }: Conversation,
  frame: TranscriptFrame,
): Line[] => {
  const mark: Segment = { ...KindMarks.agent.style, text: `${KindMarks.agent.icon} ` };
  const name: Line = [
    { ...Plain, text: 'Agent(' },
    { ...KindMarks.agent.style, text: agent.type },
    { ...Plain, text: ') ' },
  ];
  switch (agent.state) {
    case 'done':
    case 'failed': {
      const isDone = agent.state === 'done';
      // The findings fixed are in the tally, under the count of the steps that fixed them.
      const result = plainResult(agent.summary ?? '', agent.task) ?? (isDone ? null : agent.state);
      const summary = singularCounts(result ?? '').replace(ProblemsFixed, '');
      const tail: Line = [
        {
          ...(isDone ? Plain : Failed),
          text: summary === '' ? '' : ` · ${clip(summary, Math.floor(frame.size / 3))}`,
        },
        { ...Faint, text: ` (${tallyOf(agent)})` },
      ];
      const room = frame.size - 4 - segmentsWidth(name) - segmentsWidth(tail);
      const task = width(agent.task) > room ? agent.task.replace(/:.*$/, '') : agent.task;
      return wrapLine(
        mark,
        [
          ...name,
          isDone ? { ...Passed, text: '✓ ' } : { ...Failed, text: '✗ ' },
          { ...Faint, text: task },
          ...tail,
        ],
        frame.size,
      );
    }
    case 'running': {
      const steps = recentLines(agent.steps, depth, agents, frame);
      return [
        ...wrapLine(
          mark,
          [
            ...name,
            { fg: Palette.amber, text: `${frame.spinner} ` },
            { ...Plain, text: agent.task },
          ],
          frame.size,
        ),
        ...(steps.length === 0
          ? [[{ ...Faint, text: `  ⎿  ${agent.status ?? 'starting'}` }] satisfies Line]
          : steps),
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
  depth: Depth,
  { agents }: Conversation,
  frame: TranscriptFrame,
): Line[] => {
  const each = (shown: readonly WorkStep[]): Line[] =>
    stepsLines(shown, isCurrent ? depth.details : 0, '', agents, frame);

  if (isCurrent) {
    const hidden = Math.max(0, steps.length - depth.steps);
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

  const isTold = (step: WorkStep): boolean => {
    switch (step.kind) {
      case 'agent':
      case 'checks':
      case 'rules':
        return false;
      case 'call':
        return step.state !== 'done';
      case 'commit':
      case 'deferred':
      case 'finding':
      case 'hold':
      case 'note':
      case 'stop':
        return true;
    }
  };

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
  { size, spinner }: TranscriptFrame,
): Line[] =>
  wrapLine(
    { ...KindMarks.skill.style, text: `${KindMarks.skill.icon} ` },
    [
      { ...Plain, text: 'Skill(' },
      { ...KindMarks.skill.style, text: name },
      { ...Plain, text: ')' },
      {
        done: { ...Passed, text: ' ✓' },
        failed: { ...Failed, text: ' ✗' },
        running: { fg: Palette.amber, text: ` ${spinner}` },
      }[state],
      {
        ...Faint,
        text:
          detail === null ? '' : ` ${detail.replace(/^\d+$/, '#$&').replace(/\. [A-Z].*/s, '')}`,
      },
      { ...Plain, text: summary === null ? '' : ` · ${singularCounts(summary)}` },
      { ...Faint, text: endedAt === null ? '' : ` (${span(endedAt - startedAt)})` },
    ].filter(({ text }) => text !== ''),
    size,
  );

const entryLines = (
  entry: ChatEntry,
  conversation: Conversation,
  isLast: boolean,
  depth: Depth,
  frame: TranscriptFrame,
): Line[] => {
  const speaker: Segment = {
    ...KindMarks.session.style,
    fg: DeveloperColors.at(conversation.mark % DeveloperColors.length),
    text: `${KindMarks.session.icon} `,
  };
  switch (entry.kind) {
    case 'agent': {
      const agent = conversation.agents.get(entry.id);
      return agent === undefined ? [] : agentLines(agent, depth, conversation, frame);
    }
    case 'ci':
      return ciLines(entry, frame.size);
    case 'message':
      return messageLines(entry.text, speaker, frame.size);
    case 'plan':
      return planLines(
        entry,
        conversation.entries.findLast(other => other.kind === 'plan' && other.id === entry.id) ===
          entry,
        speaker,
        frame,
      );
    case 'prompt':
      return wrapLine({ ...Faint, text: '> ' }, [{ ...Strong, text: entry.text }], frame.size);
    case 'question':
      // A question still open is asked above the input, where it cannot scroll away.
      return entry.answer === null
        ? []
        : [
            ...messageLines(entry.prompt, { fg: Palette.amber, text: '⏸ ' }, frame.size),
            ...wrapLine({ ...Faint, text: '  ⎿  ' }, inline(entry.answer, Strong), frame.size),
          ];
    case 'skill':
      return skillLines(entry, frame);
    case 'work':
      return workLines(
        stepsWithin(conversation.steps, entry),
        isLast && !conversation.isYourMove,
        depth,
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
    case 'plan':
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
 * conversation since it began on screen. A plan being read stays last, below whatever runs.
 */
export const transcriptOf = (conversation: Conversation, frame: TranscriptFrame): Transcript => {
  const plans = plansInReview(conversation);
  const entries = [
    ...conversation.entries.filter(entry => entry.kind !== 'plan' || !plans.includes(entry)),
    ...plans,
  ];

  const height = (blocks: readonly (readonly Line[])[]): number =>
    blocks.reduce((sum, block) => sum + block.length, 0);

  const layOut = (depth: Depth): readonly (readonly Line[])[] =>
    entries.map((entry, index) => {
      const lines = entryLines(
        entry,
        conversation,
        entry === conversation.entries.at(-1),
        depth,
        frame,
      );
      const before = index === 0 ? undefined : entries.at(index - 1);
      const isApart =
        before === undefined ||
        isSaid(entry) ||
        isSaid(before) ||
        isRunning(entry, conversation) ||
        isRunning(before, conversation);
      return lines.length === 0 ? [] : isApart ? [[], ...lines] : lines;
    });

  const lastSaid = entries.findLastIndex(isSaid);
  const firstRunning = entries.findIndex(entry => isRunning(entry, conversation));
  const liveFrom = Math.max(0, firstRunning < 0 ? lastSaid : Math.min(firstRunning, lastSaid));
  const least = Depths[Depths.length - 1];
  const blocks = layOut(
    Depths.find(depth => height(layOut(depth).slice(liveFrom)) <= frame.room) ?? least,
  );
  const prompt = entries.findLastIndex(({ kind }) => kind === 'prompt');
  return {
    lines: blocks.flat(),
    promptAt: prompt < 0 ? null : height(blocks.slice(0, prompt)) + 1,
  };
};
