import type { ChatEntry, Conversation, OpenQuestion } from '../entry/conversation.ts';
import type { EntryHost, Tile } from '../entry/host.ts';
import type { ChatChoice } from '../events.ts';
import type { BoardState, PullRequestRow } from '../state.ts';
import type { ProfileBadge } from './context.ts';
import type { Rect } from './effects.ts';
import type { Segment, Style } from './grid.ts';

import { openQuestions } from '../entry/conversation.ts';
import { isWriting } from '../entry/host.ts';
import { runningAgents } from '../tree.ts';

import { drawTooSmall, profileSegments, segmentsWidth, speedSegments } from './chrome.ts';
import { MinColumns, MinRows } from './context.ts';
import { chars, fit, Grid, width } from './grid.ts';
import { clock, DeveloperColors, Palette, span, SpinnerFrames } from './theme.ts';

/**
 * Describes what one frame of the entry view is drawn from.
 */
export interface EntryFrame {
  cols: number;
  host: EntryHost;
  /**
   * Whether real agents play the run, which has no speed to set.
   */
  isRealTime: boolean;
  /**
   * Seconds since the app started, which the spinners and the cursor turn on.
   */
  now: number;
  /**
   * The speed before the last change, which the header names.
   */
  previousSpeed: null | number;
  /**
   * Why the agents cannot go on, or null while they can.
   */
  problem: null | string;
  profile: ProfileBadge;
  rows: number;
  /**
   * The run's own clock, which the working line counts in.
   */
  runClock: number;
  speed: number;
  state: BoardState;
  /**
   * Why the run stands still, where it does.
   */
  stopped: null | string;
}

type Line = Segment[];

/**
 * Defines the most pull requests a tile sums up under its title.
 */
const PullRequestRows = 3;

/**
 * Defines the most rows an input grows to before it scrolls.
 */
const InputRows = 6;

const Plain: Style = { fg: Palette.text };
const Faint: Style = { fg: Palette.muted };

/**
 * Sets text with its `code` in bold and the marks dropped, as Claude Code prints it.
 */
const inline = (text: string, style: Style): Segment[] =>
  text
    .split('`')
    .map(
      (part, index): Segment =>
        index % 2 === 1 ? { ...style, bold: true, text: part } : { ...style, text: part },
    )
    .filter(part => part.text !== '');

/**
 * Breaks styled text into lines at spaces, the first beginning with `lead` and the rest under its
 * text.
 */
const wrapLine = (lead: Segment, body: readonly Segment[], size: number): Line[] => {
  const indent = width(lead.text);
  const room = Math.max(1, size - indent);
  const cells = body.flatMap(({ text, ...style }) =>
    chars(text).map(character => ({ character, style })),
  );
  const lines: Line[] = [];
  let from = 0;
  do {
    let to = Math.min(cells.length, from + room);
    if (to < cells.length) {
      const space = cells.slice(from, to + 1).findLastIndex(cell => cell.character === ' ');
      to = space > 0 ? from + space : to;
    }
    const parts = cells.slice(from, to).reduce<Segment[]>((line, { character, style }) => {
      const last = line.at(-1);
      return last !== undefined && last.bold === style.bold && last.fg === style.fg
        ? [...line.slice(0, -1), { ...last, text: last.text + character }]
        : [...line, { ...style, text: character }];
    }, []);
    lines.push([lines.length === 0 ? lead : { text: ' '.repeat(indent) }, ...parts]);
    from = to;
    while (cells[from]?.character === ' ') {
      from += 1;
    }
  } while (from < cells.length);
  return lines;
};

/**
 * Lays out a message's own lines, each wrapped under its text, so a numbered plan keeps its shape.
 */
const messageLines = (text: string, size: number): Line[] =>
  text.split('\n').flatMap((line, index) => {
    const [mark = '', item = ''] =
      /^\s*(?:(?:\d+\.|[-•])\s+)?/.exec(line)?.slice(0, 1).concat('') ?? [];
    const lead: Segment =
      index === 0 ? { ...Plain, text: `⏺ ${mark}${item}` } : { ...Plain, text: `  ${mark}${item}` };
    return wrapLine(lead, inline(line.slice(mark.length), Plain), size);
  });

const toolColor = (state: 'done' | 'failed' | 'running'): string => {
  switch (state) {
    case 'done':
      return Palette.green;
    case 'failed':
      return Palette.red;
    case 'running':
      return Palette.amber;
  }
};

const resultLines = (text: string, size: number, style: Style): Line[] =>
  wrapLine({ ...Faint, text: '  ⎿  ' }, inline(text, style), size);

const entryLines = (entry: ChatEntry, size: number): Line[] => {
  switch (entry.kind) {
    case 'message':
      return messageLines(entry.text, size);
    case 'prompt':
      return wrapLine({ ...Faint, text: '> ' }, [{ ...Plain, bold: true, text: entry.text }], size);
    case 'question':
      // A question still open is asked above the input, where it cannot scroll away.
      return entry.answer === null
        ? []
        : [
            ...wrapLine({ fg: Palette.amber, text: '⏸ ' }, inline(entry.prompt, Plain), size),
            ...resultLines(entry.answer, size, { ...Plain, bold: true }),
          ];
    case 'tool':
      return [
        ...wrapLine(
          { fg: toolColor(entry.state), text: '⏺ ' },
          [
            { ...Plain, bold: true, text: entry.tool },
            { ...Plain, text: `(${entry.detail})` },
          ],
          size,
        ),
        ...(entry.result === null
          ? []
          : resultLines(
              entry.result,
              size,
              entry.state === 'failed' ? { fg: Palette.red } : Faint,
            )),
      ];
  }
};

/**
 * Lays out a conversation as lines, with a blank one between what was said and what was done.
 */
const conversationLines = (entries: readonly ChatEntry[], size: number): Line[] =>
  entries.flatMap(entry => {
    const lines = entryLines(entry, size);
    return lines.length === 0 ? [] : [[], ...lines];
  });

const ChoiceWords: Readonly<Record<ChatChoice, string>> = { a: 'always', n: 'no', y: 'yes' };

/**
 * Lays out the question waiting on the developer, in a box of its own so it is seen from any tile.
 */
const questionLines = (questions: readonly OpenQuestion[], size: number): Line[] => {
  const question = questions.at(0);
  if (question === undefined) {
    return [];
  }
  const edge: Style = { bold: true, fg: Palette.amber };
  const room = size - 4;
  const title = ' ⏸ CLAUDE IS ASKING ';
  const lines = [
    ...wrapLine({ text: '' }, inline(question.prompt, { ...Plain, bold: true }), room),
    ...wrapLine(
      { text: '' },
      [
        ...question.choices.flatMap((choice): Segment[] => [
          { ...edge, text: choice },
          { ...Plain, text: ` ${ChoiceWords[choice]}   ` },
        ]),
        {
          ...Faint,
          text:
            questions.length === 1 ? 'or type a reply' : `${questions.length - 1} more after this`,
        },
      ],
      room,
    ),
  ];
  return [
    [{ ...edge, text: `┌─${title}${'─'.repeat(Math.max(0, size - 3 - width(title)))}┐` }],
    ...lines.map(
      (line): Line => [
        { ...edge, text: '│ ' },
        ...line,
        { text: ' '.repeat(Math.max(0, room - segmentsWidth(line))) },
        { ...edge, text: ' │' },
      ],
    ),
    [{ ...edge, text: `└${'─'.repeat(size - 2)}┘` }],
  ];
};

const CheckWords: Readonly<Record<PullRequestRow['checks'], null | Segment>> = {
  failing: { bold: true, fg: Palette.red, text: 'CI ✗' },
  none: null,
  passing: { fg: Palette.green, text: 'CI ✓' },
  pending: { fg: Palette.amber, text: 'CI running' },
};

const ReviewWords: Readonly<Record<PullRequestRow['review'], null | Segment>> = {
  approved: { fg: Palette.green, text: 'approved' },
  'changes-requested': { fg: Palette.amber, text: 'changes requested' },
  commented: null,
  none: null,
};

/**
 * Sums up one pull request as a stakeholder reads it: how far it got, its checks, and its review.
 */
const pullRequestLine = (row: PullRequestRow, state: BoardState): Line => {
  const comments = state.activity.reviewCards
    .filter(card => card.pullRequest === row.number)
    .flatMap(card => card.threads);
  const answered = comments.filter(({ answeredDisplay }) => answeredDisplay !== null).length;
  const checks = row.merged ? null : CheckWords[row.checks];
  const review = row.merged ? null : ReviewWords[row.review];
  const parts: Segment[] = [
    row.merged
      ? { fg: Palette.green, text: 'merged' }
      : row.isDraft
        ? { ...Faint, text: 'draft' }
        : { ...Plain, text: 'open' },
    ...(checks === null ? [] : [checks]),
    ...(row.conflict === '' || row.merged
      ? []
      : [{ bold: true, fg: Palette.red, text: 'conflict' }]),
    ...(review === null ? [] : [review]),
    ...(comments.length === 0
      ? []
      : [
          answered === comments.length
            ? { ...Faint, text: `${answered} ${answered === 1 ? 'comment' : 'comments'} answered` }
            : { fg: Palette.amber, text: `${answered} of ${comments.length} comments answered` },
        ]),
  ];
  return [
    { bold: true, ...Plain, text: `#${row.number} ` },
    ...parts.flatMap((part, index) => (index === 0 ? [part] : [{ ...Faint, text: ' · ' }, part])),
  ];
};

/**
 * Lists a developer's pull requests, one to a line, with the newest kept where they do not all fit.
 */
const pullRequestLines = (login: string, state: BoardState): Line[] => {
  const rows = Object.values(state.pullRequests)
    .filter(row => row.author === login)
    .sort((a, b) => a.number - b.number);
  const hidden = Math.max(0, rows.length - PullRequestRows);
  return rows
    .slice(hidden)
    .map((row, index) => [
      ...pullRequestLine(row, state),
      ...(index === 0 && hidden > 0 ? [{ ...Faint, text: `   +${hidden} earlier` }] : []),
    ]);
};

/**
 * Finds where each line of typed text starts, broken after the last space that fits, so the cursor
 * keeps its place in the text; a word longer than a line is cut.
 */
const rowStarts = (cells: readonly string[], room: number): readonly number[] => {
  const starts = [0];
  let from = 0;
  while (cells.length - from > room) {
    const space = cells.slice(from, from + room).lastIndexOf(' ');
    from += space < 0 ? room : space + 1;
    starts.push(from);
  }
  return starts;
};

const inputLines = (
  tile: Tile,
  isFocused: boolean,
  question: OpenQuestion | undefined,
  size: number,
  now: number,
): Line[] => {
  const room = size - 3;
  const cells = chars(tile.input);
  const cursor = isFocused && (tile.typing !== null || now % 1 < 0.6);
  if (cells.length === 0) {
    return [
      [
        { ...(isFocused ? Plain : Faint), text: '> ' },
        ...(isFocused ? [{ ...Plain, text: cursor ? '▌' : ' ' }] : []),
        {
          ...Faint,
          text:
            question === undefined
              ? 'Tell Claude what to do'
              : `${question.choices.join(', ')} or your own words`,
        },
      ],
    ];
  }
  // The cell after the text is the cursor's, so a full last line wraps it onto one of its own.
  const shown = [...cells, ' '];
  const starts = rowStarts(shown, room);
  const top = Math.max(
    0,
    Math.min(
      starts.length - InputRows,
      starts.findLastIndex(from => from <= tile.cursor) - InputRows + 1,
    ),
  );
  return starts
    .map((from, row): Line => {
      const part = shown.slice(from, starts.at(row + 1) ?? shown.length);
      const at = tile.cursor - from;
      const here = cursor && at >= 0 && at < part.length;
      return [
        { ...Plain, text: row === 0 ? '> ' : '  ' },
        { ...Plain, text: part.slice(0, here ? at : part.length).join('') },
        ...(here
          ? [
              { ...Plain, text: '▌' },
              { ...Plain, text: part.slice(at + 1).join('') },
            ]
          : []),
      ];
    })
    .slice(top, top + InputRows);
};

interface Work {
  /**
   * What Claude is on now, the newest call that has not returned.
   */
  activity: null | string;
  agents: number;
  busy: boolean;
}

/**
 * Defines what the status line says Claude is doing with a tool; any other tool goes by its own
 * name.
 */
const ToolWords: ReadonlyMap<string, string> = new Map([
  ['Agent', 'Running'],
  ['Edit', 'Editing'],
  ['Read', 'Reading'],
  ['Review', 'Reviewing'],
  ['Skill', 'Following'],
  ['Write', 'Writing'],
]);

const workOf = (conversation: Conversation, state: BoardState): Work => {
  const agents = runningAgents(state.tree, conversation.login);
  const call = conversation.entries.findLast(
    entry => entry.kind === 'tool' && entry.state === 'running',
  );
  return {
    activity:
      call?.kind === 'tool' ? `${ToolWords.get(call.tool) ?? call.tool} ${call.detail}` : null,
    agents,
    busy: !conversation.isYourMove,
  };
};

/**
 * Writes Claude's own status line: what it is on, for how long, and how many agents are at work.
 */
const workingLine = (
  conversation: Conversation,
  work: Work,
  spinner: string,
  stopped: null | string,
  runClock: number,
): Line => [
  {
    fg: Palette.amber,
    text: stopped === null ? `${spinner} ${work.activity ?? 'Working'}… ` : `⏸ ${stopped} `,
  },
  {
    ...Faint,
    text: `(${[
      ...(conversation.promptedAt === null ? [] : [span(runClock - conversation.promptedAt)]),
      ...(work.agents === 0
        ? []
        : [`${work.agents} ${work.agents === 1 ? 'agent' : 'agents'} running`]),
    ].join(' · ')})`,
  },
];

const drawTile = (
  grid: Grid,
  { host, now, runClock, state, stopped }: EntryFrame,
  tile: Tile,
  rect: Rect,
  isFocused: boolean,
): void => {
  const conversation = host.chat.conversations.find(entry => entry.login === tile.login);
  const questions = conversation === undefined ? [] : openQuestions(conversation);
  const work =
    conversation === undefined
      ? { activity: null, agents: 0, busy: false }
      : workOf(conversation, state);
  const spinner =
    stopped === null ? (SpinnerFrames.at(Math.floor(now * 10) % SpinnerFrames.length) ?? '') : '⏸';
  const asks = questions.length > 0;
  const edge: Style = { bold: isFocused, fg: isFocused ? Palette.accent : Palette.rail };
  grid.box(rect.x, rect.y, rect.w, rect.h, edge, isFocused);
  grid.hit(
    rect.x,
    rect.y,
    rect.w,
    rect.h,
    { kind: 'developer', login: tile.login },
    `talk as ${tile.name}`,
  );
  const color = DeveloperColors.at((conversation?.mark ?? 0) % DeveloperColors.length);
  grid.segments(
    rect.x + 1,
    rect.y,
    [
      { fg: color, text: ' ■ ' },
      isFocused
        ? { bold: true, fg: Palette.accent, text: `▶ ${tile.name} ` }
        : { ...Faint, text: `${tile.name} ` },
      { ...(isFocused ? Plain : Faint), text: `@${tile.login} ` },
    ],
    rect.w - 2,
  );
  const status: Segment[] = asks
    ? [{ bold: true, fg: Palette.amber, text: ' ⏸ NEEDS AN ANSWER ' }]
    : work.busy
      ? [{ fg: Palette.amber, text: ` ${spinner} ${stopped === null ? 'working' : 'paused'} ` }]
      : conversation?.promptedAt == null
        ? [{ ...Faint, text: ' idle ' }]
        : [{ bold: true, ...Plain, text: ' your move ' }];
  grid.segments(rect.x + rect.w - 1 - segmentsWidth(status), rect.y, status);

  const x = rect.x + 2;
  const size = rect.w - 4;
  const input = inputLines(tile, isFocused, questions.at(0), size - 2, now);
  const boxY = rect.y + rect.h - 3 - input.length;
  // Two questions at once must not look alike: only the tile the keys go to has its input lit.
  const boxEdge: Style = { fg: isFocused ? (asks ? Palette.amber : Palette.text) : Palette.rail };
  grid.put(x, boxY, `╭${'─'.repeat(size - 2)}╮`, boxEdge);
  input.forEach((line, index) => {
    grid.put(x, boxY + 1 + index, '│', boxEdge);
    grid.segments(x + 2, boxY + 1 + index, line, size - 3);
    grid.put(x + size - 1, boxY + 1 + index, '│', boxEdge);
  });
  grid.put(x, boxY + 1 + input.length, `╰${'─'.repeat(size - 2)}╯`, boxEdge);

  const head: Line[] = [
    [
      { fg: Palette.amber, text: '✻ ' },
      { bold: true, ...Plain, text: 'Claude Code' },
      { ...Faint, text: ` · ${state.run?.product ?? 'larder'} · opus` },
    ],
    ...pullRequestLines(tile.login, state),
  ];
  const top = rect.y + 1;
  head.forEach((line, index) => grid.segments(x, top + index, line, size));
  const from = top + head.length;
  grid.put(x, from, '─'.repeat(size), { fg: Palette.rail });

  const foot = asks
    ? questionLines(questions, size)
    : work.busy && conversation !== undefined
      ? [workingLine(conversation, work, spinner, stopped, runClock)]
      : [];
  const lines = conversation === undefined ? [] : conversationLines(conversation.entries, size);
  const room = Math.max(1, boxY - foot.length - 1 - (from + 1));
  // Scrolling past the first line stops there, so the keys back down act at once.
  tile.scroll = Math.min(tile.scroll, Math.max(0, lines.length - room));
  const end = lines.length - tile.scroll;
  const shown = lines.slice(Math.max(0, end - room), end);
  // A conversation starts at the top and grows down to the input, as in Claude Code.
  shown.forEach((line, index) => grid.segments(x, from + 1 + index, line, size));
  // Claude's status line follows what it last said; a question stays on the input that answers it.
  const footY = asks ? boxY - foot.length : from + 1 + shown.length + 1;
  foot.forEach((line, index) => grid.segments(x, footY + index, line, size));
  if (tile.scroll > 0) {
    const note = ` ▼ ${tile.scroll} more below `;
    grid.put(x + size - width(note) - 2, boxY, note, { fg: Palette.amber });
  }
};

/**
 * Draws the header in the panels' own words, so the two views read as one app.
 */
const drawHeader = (
  grid: Grid,
  { cols, isRealTime, previousSpeed, problem, profile, runClock, speed, stopped }: EntryFrame,
): void => {
  const right: Segment[] =
    problem === null
      ? stopped === null
        ? []
        : [{ bold: true, fg: Palette.amber, text: `⏸ ${stopped} ` }]
      : [
          {
            bold: true,
            fg: Palette.red,
            text: `✗ ${fit(problem, Math.min(width(problem), Math.floor(cols / 2)))} `,
          },
        ];
  grid.segments(
    0,
    0,
    [
      { bold: true, text: ' MOTLEY FOOL DEMO ' },
      ...profileSegments(profile),
      ...(isRealTime ? [] : [{ text: '  ' }, ...speedSegments(speed, previousSpeed)]),
      { ...Faint, text: '  run clock ' },
      { bold: true, fg: Palette.title, text: clock(runClock) },
    ],
    cols - segmentsWidth(right) - 1,
  );
  grid.segments(cols - segmentsWidth(right), 0, right);
};

interface FooterKey {
  does: string;
  flips?: true;
  name: string;
  /**
   * Set on a key that only a simulated run has a use for.
   */
  simulated?: true;
}

const FooterKeys: readonly FooterKey[] = [
  { does: 'developer', name: '←→' },
  { does: 'scroll', name: '↑↓' },
  { does: 'send', name: '⏎' },
  { does: 'speed', name: '+ -', simulated: true },
  { does: 'panels', flips: true, name: 'tab' },
  { does: 'menu', name: 'm' },
  { does: 'keys', name: '?' },
];

const drawFooter = (grid: Grid, y: number, resumes: boolean, isRealTime: boolean): void => {
  const keys: readonly FooterKey[] = [
    ...(resumes ? [{ does: 'resume', name: 'space' }] : []),
    ...FooterKeys.filter(({ simulated }) => simulated !== true || !isRealTime),
  ];
  let x = 1;
  for (const { does, flips, name } of keys) {
    const end = grid.put(
      grid.put(x, y, name, { bold: true, fg: Palette.title }),
      y,
      ` ${does}`,
      Faint,
    );
    if (flips === true) {
      grid.hit(x, y, end - x, 1, { kind: 'flip-view' }, 'show the panels');
    }
    x = end + 3;
  }
};

/**
 * Draws one frame of the entry view: a conversation with Claude per developer, under the run's
 * header.
 */
export const renderEntry = (frame: EntryFrame): Grid => {
  if (frame.cols < MinColumns || frame.rows < MinRows) {
    return drawTooSmall(frame.cols, frame.rows, MinColumns, MinRows);
  }
  const grid = new Grid(frame.cols, frame.rows);
  drawHeader(grid, frame);
  const size = frame.cols / frame.host.tiles.length;
  frame.host.tiles.forEach((tile, index) => {
    const x = Math.floor(index * size);
    const rect = { h: frame.rows - 2, w: Math.floor((index + 1) * size) - x, x, y: 1 };
    drawTile(grid, frame, tile, rect, index === frame.host.focus);
  });
  drawFooter(
    grid,
    frame.rows - 1,
    frame.stopped !== null && !isWriting(frame.host),
    frame.isRealTime,
  );
  return grid;
};
