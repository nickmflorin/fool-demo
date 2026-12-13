import type { OpenQuestion } from '../entry/conversation.ts';
import type { EntryHost, Tile } from '../entry/host.ts';
import type { ChatChoice } from '../events.ts';
import type { BoardState, PullRequestRow } from '../state.ts';
import type { ProfileBadge } from './context.ts';
import type { Rect } from './effects.ts';
import type { Segment, Style } from './grid.ts';
import type { Line } from './lines.ts';
import type { KeyHint } from './nav.ts';

import { openQuestions } from '../entry/conversation.ts';
import { nextPrompt } from '../entry/host.ts';

import {
  drawPause,
  drawTooSmall,
  profileSegments,
  segmentsWidth,
  speedSegments,
} from './chrome.ts';
import { MinColumns, MinRows } from './context.ts';
import { chars, clip, fit, Grid, width } from './grid.ts';
import { Faint, inline, isContinued, Plain, wrapLine } from './lines.ts';
import { GuardMarks, kindLegend } from './marks.ts';
import { runningLines } from './running.ts';
import { clock, DeveloperColors, Palette, span, SpinnerFrames } from './theme.ts';
import { transcriptOf } from './transcript.ts';

/**
 * Describes what one frame of the entry view is drawn from.
 */
/**
 * Defines why a run stands still: the word for it, its reason where it has one, and the key that
 * carries it on.
 */
export interface Stop {
  key: KeyHint;
  label: 'HELD' | 'PAUSED';
  reason: null | string;
}

export interface EntryFrame {
  cols: number;
  /**
   * Whether the header says how fast the run plays, since it takes a speed.
   */
  hasSpeed: boolean;
  host: EntryHost;
  /**
   * Whether a person is at the keyboard, so a tile says which key types its rehearsed prompt. A
   * film presses its own.
   */
  isKeyed?: boolean;
  /**
   * Whether real agents play the run, live or from a log.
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
   * Why the run stands still and the key that carries it on, where it does.
   */
  stopped: null | Stop;
}

/**
 * Defines the most pull requests a tile sums up under its title.
 */
const PullRequestRows = 3;

/**
 * Defines the most agents running now that a tile lists.
 */
const RunningRows = 9;

/**
 * Defines the rows a tile keeps for the conversation before the agents running are cut short.
 */
const LeastTranscriptRows = 8;

/**
 * Defines the most rows an input grows to before it scrolls.
 */
const InputRows = 6;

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
    ...question.prompt
      .split('\n')
      .flatMap(line => wrapLine({ text: '' }, inline(line, { ...Plain, bold: true }), room)),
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

/**
 * Returns which keys type a tile's next rehearsed prompt, or null where it has none to start.
 */
const promptHint = (host: EntryHost, tile: Tile): null | string => {
  const away = host.tiles.indexOf(tile) - host.focus;
  return nextPrompt(tile) === undefined
    ? null
    : `press ${away < 0 ? '← then ' : away > 0 ? '→ then ' : ''}⏎ and the next prompt types itself`;
};

const inputLines = (
  tile: Tile,
  isFocused: boolean,
  question: OpenQuestion | undefined,
  size: number,
  now: number,
  hint: null | string,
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
          ...(question === undefined && hint !== null ? Plain : Faint),
          text:
            question === undefined
              ? (hint ?? 'Tell Claude what to do')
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

/**
 * Defines the rows that what was asked takes at the top of a tile, with the blank one under it.
 */
const PinnedRows = 2;

/**
 * Ends a line that goes on below it in a mark that says so, at a word.
 */
const cutShort = (line: Line, size: number): Line => {
  const mark: Segment = { ...Faint, text: ' …' };
  const last = line.at(-1);
  const over = segmentsWidth(line) + width(mark.text) - size;
  if (last === undefined || over <= 0) {
    return [...line, mark];
  }
  return [
    ...line.slice(0, -1),
    { ...last, text: clip(last.text, width(last.text) - over + 1).replace(/…$/, '') },
    mark,
  ];
};

const drawTile = (
  grid: Grid,
  { host, isKeyed, isRealTime, now, runClock, state, stopped }: EntryFrame,
  tile: Tile,
  rect: Rect,
  isFocused: boolean,
): void => {
  const conversation = host.chat.conversations.find(entry => entry.login === tile.login);
  const questions = conversation === undefined ? [] : openQuestions(conversation);
  const isBusy = conversation !== undefined && !conversation.isYourMove;
  const spinner =
    stopped === null ? (SpinnerFrames.at(Math.floor(now * 10) % SpinnerFrames.length) ?? '') : '⏸';
  const stillness =
    stopped === null
      ? null
      : [stopped.label.toLowerCase(), ...(stopped.reason === null ? [] : [stopped.reason])].join(
          ': ',
        );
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
    : isBusy
      ? [{ fg: Palette.amber, text: ` ${spinner} ${stopped === null ? 'working' : 'paused'} ` }]
      : conversation?.promptedAt == null
        ? [{ ...Faint, text: ' idle ' }]
        : [{ bold: true, ...Plain, text: ' your move ' }];
  grid.segments(rect.x + rect.w - 1 - segmentsWidth(status), rect.y, status);

  const x = rect.x + 2;
  const size = rect.w - 4;
  const input = inputLines(
    tile,
    isFocused,
    questions.at(0),
    size - 2,
    now,
    isKeyed === true ? promptHint(host, tile) : null,
  );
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

  // A real session and its agents run on one model, so any agent names it.
  const model =
    conversation?.model ?? (isRealTime ? conversation?.agents.values().next().value?.model : null);
  const head: Line[] = [
    [
      { fg: Palette.amber, text: '✻ ' },
      { bold: true, ...Plain, text: 'Claude Code' },
      {
        ...Faint,
        text: ['', state.run?.product ?? 'larder', ...(model == null ? [] : [model])].join(' · '),
      },
    ],
    ...pullRequestLines(tile.login, state),
  ];
  const top = rect.y + 1;
  head.forEach((line, index) => grid.segments(x, top + index, line, size));
  const from = top + head.length;
  grid.put(x, from, '─'.repeat(size), { fg: Palette.rail });

  // What waits on the developer is laid out first, then what runs now, and the conversation last.
  const asked = questionLines(questions, size);
  const rows = boxY - from - 1 - asked.length;
  const running =
    conversation === undefined
      ? []
      : runningLines(conversation, {
          limit: Math.max(2, Math.min(RunningRows, rows - LeastTranscriptRows)),
          runClock,
          size,
          spinner,
          stopped: stillness,
        });
  const foot = [...running, ...asked];
  const room = Math.max(1, rows - running.length);
  const isWaiting = isBusy && !asks && running.length === 0;
  const { lines: said, promptAt } =
    conversation === undefined
      ? { lines: [], promptAt: null }
      : transcriptOf(conversation, { room: isWaiting ? room - 2 : room, size, spinner });
  const thinking =
    stillness ?? `Thinking… ${span(runClock - (conversation?.promptedAt ?? runClock))}`;
  const lines: readonly Line[] = isWaiting
    ? [...said, [], [{ fg: Palette.amber, text: `${spinner} ${thinking}` }]]
    : said;
  // Scrolling past the first line stops there, so the keys back down act at once.
  tile.scroll = Math.min(tile.scroll, Math.max(0, lines.length - room));
  const end = lines.length - tile.scroll;
  const start = Math.max(0, end - room);
  // A conversation starts at the top and grows down to the input, as in Claude Code.
  lines.slice(start, end).forEach((line, index) => grid.segments(x, from + 1 + index, line, size));
  const prompt = promptAt === null ? undefined : lines[promptAt];
  if (prompt !== undefined && promptAt !== null && promptAt < start && tile.scroll === 0) {
    /* What was asked stays in sight while its answer grows past the top, apart from the line cut
       short under it, and in place of what is left there of itself or of a line nearly past. */
    const after = lines.findIndex((line, index) => index > promptAt && line.length === 0);
    const left = lines.slice(start + PinnedRows).findIndex(line => !isContinued(line));
    const covered = Math.min(
      room,
      Math.max(after - start, PinnedRows + (left > 0 && left <= PinnedRows ? left : 0)),
    );
    for (let row = 1; row <= covered; row += 1) {
      grid.put(x, from + row, ' '.repeat(size), Plain);
    }
    grid.segments(x, from + 1, after === promptAt + 1 ? prompt : cutShort(prompt, size), size);
  }
  foot.forEach((line, index) => grid.segments(x, boxY - foot.length + index, line, size));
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
  { cols, hasSpeed, previousSpeed, problem, profile, runClock, speed }: EntryFrame,
): void => {
  const right: Segment[] =
    problem === null
      ? []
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
      ...(hasSpeed ? [{ text: '  ' }, ...speedSegments(speed, previousSpeed)] : []),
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
  { does: 'diagnostics', flips: true, name: 'tab' },
  { does: 'agents', name: '⇧tab' },
  { does: 'menu', name: 'm' },
  { does: 'keys', name: '?' },
];

/**
 * Draws what each mark in the conversations stands for at the right of the footer, as much of it as
 * fits past the keys.
 */
const drawLegend = (grid: Grid, y: number, from: number): void => {
  const kinds = kindLegend();
  const guards = (['held', 'finding', 'fixed'] as const).map(
    (mark): Segment => ({
      ...GuardMarks[mark].style,
      text: `  ${GuardMarks[mark].icon} ${mark}`,
    }),
  );
  const legend = [[...kinds, ...guards], kinds].find(
    segments => from + segmentsWidth(segments) < grid.cols,
  );
  if (legend !== undefined) {
    grid.segments(grid.cols - segmentsWidth(legend) - 1, y, legend);
  }
};

const drawFooter = (grid: Grid, isRealTime: boolean): void => {
  const y = grid.rows - 1;
  let x = 1;
  for (const { does, flips, name } of FooterKeys.filter(
    ({ simulated }) => simulated !== true || !isRealTime,
  )) {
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
  drawLegend(grid, y, x);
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
  if (frame.stopped === null) {
    drawFooter(grid, frame.isRealTime);
  } else {
    drawPause(grid, frame.stopped.reason, [frame.stopped.key], frame.stopped.label);
  }
  return grid;
};
