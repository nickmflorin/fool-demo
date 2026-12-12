import type { FrameContext, ProfileBadge } from './context.ts';
import type { Rect } from './effects.ts';
import type { Segment, Style } from './grid.ts';
import type { KeyHint } from './nav.ts';

import { liveToasts, ToastSeconds } from '../activity.ts';
import { currentCaption } from '../state.ts';
import { runningAgents } from '../tree.ts';
import { baseName } from '../words.ts';

import { isOpen } from './context.ts';
import { shownPanels } from './desk.ts';
import { Grid, width } from './grid.ts';
import { deskKeys, deskTrail, navSegments } from './nav.ts';
import { clock, easeOut, mix, Palette, shortClock } from './theme.ts';

export const segmentsWidth = (parts: Segment[]): number =>
  parts.reduce((sum, part) => sum + width(part.text), 0);

export const centered = (grid: Grid, y: number, parts: Segment[], x = 0, w = grid.cols): void => {
  const total = segmentsWidth(parts);
  grid.segments(x + Math.max(0, Math.floor((w - total) / 2)), y, parts, w);
};

/**
 * A rounded panel frame with its title set into the top edge.
 */
export const panel = (
  grid: Grid,
  rect: Rect,
  title: Segment[],
  style: Style = { fg: Palette.rail },
): void => {
  const { h, w, x, y } = rect;
  grid.put(x, y, `╭${'─'.repeat(Math.max(0, w - 2))}╮`, style);
  for (let row = y + 1; row < y + h - 1; row += 1) {
    grid.put(x, row, '│', style);
    grid.put(x + w - 1, row, '│', style);
  }
  grid.put(x, y + h - 1, `╰${'─'.repeat(Math.max(0, w - 2))}╯`, style);
  if (title.length > 0) {
    grid.segments(x + 2, y, [{ text: ' ' }, ...title, { text: ' ' }], w - 4);
  }
};

/**
 * Returns how an engine speed is described: real time and the fastest speed by name, any other
 * against the speed it came from, since ×6 is still six times real time and only slow beside ×60.
 */
const speedWords = (speed: number, previous: null | number): string =>
  speed === 1
    ? ' · real time'
    : speed >= 60
      ? ' · sped up'
      : previous === null || previous === speed
        ? ''
        : previous > speed
          ? ` · slowed from ×${previous}`
          : ` · sped up from ×${previous}`;

/**
 * Writes how fast an engine run plays, and what it was slowed or sped up from.
 */
export const speedSegments = (speed: number, previous: null | number): Segment[] => [
  { bold: true, fg: Palette.amber, text: `×${speed}` },
  { fg: Palette.muted, text: speedWords(speed, previous) },
];

const ModeTags: Record<'autonomous' | 'manual', Segment[]> = {
  autonomous: [],
  manual: [{ text: '  ' }, { bg: Palette.amber, bold: true, fg: Palette.ink, text: ' MANUAL ' }],
};

/**
 * Returns the header's tag for an engine run: MANUAL while the presenter chooses each action, then
 * how fast it plays.
 */
export const speedTag = (
  mode: 'autonomous' | 'manual',
  speed: number,
  previous: null | number,
): Segment[] => [...ModeTags[mode], { text: '  ' }, ...speedSegments(speed, previous)];

export const labelSegments = (ctx: FrameContext): Segment[] => {
  const run = ctx.state.run;
  const label = run === null ? 'REPLAY' : run.label;
  const text = run !== null && run.label !== 'SIMULATED RUN' ? `${label} · ${run.runDate}` : label;
  return [{ bg: Palette.amber, bold: true, fg: Palette.ink, text: ` ${text} ` }];
};

/**
 * Returns one part of the demo as a badge: real in the fail color, so it is never missed, simulated
 * in plain bold.
 */
const part = (real: boolean, whenReal: string, whenSimulated: string): Segment =>
  real
    ? { bg: Palette.fail, bold: true, fg: Palette.white, text: ` ${whenReal} ` }
    : { bold: true, fg: Palette.title, text: ` ${whenSimulated} ` };

/**
 * Names the demo's mode in one word: LIVE where real agents or a real GitHub take part, DEV where
 * everything is simulated.
 */
const modeWord = (profile: ProfileBadge): 'DEV' | 'LIVE' => {
  switch (profile.github) {
    case 'real':
      return 'LIVE';
    case 'simulated':
      switch (profile.agents) {
        case 'live':
          return 'LIVE';
        case 'scripted':
        case undefined:
          return 'DEV';
      }
  }
};

/**
 * Builds the key that opens a pull request, offered only where it is on github.com.
 */
const openKey = (github: ProfileBadge['github'] | undefined): Segment[] => {
  switch (github) {
    case 'real':
      return [
        { fg: Palette.faint, text: ' · ' },
        { bold: true, fg: Palette.title, text: 'o' },
        { fg: Palette.muted, text: ' open on GitHub' },
      ];
    case 'simulated':
    case undefined:
      return [];
  }
};

const ciParts = (ci: ProfileBadge['ci']): Segment[] => {
  switch (ci) {
    case 'actions':
      return [{ text: ' ' }, part(true, 'GITHUB ACTIONS', 'SIMULATED CI')];
    case 'simulated':
      return [{ text: ' ' }, part(false, 'GITHUB ACTIONS', 'SIMULATED CI')];
    case undefined:
      return [];
  }
};

const agentParts = (agents: ProfileBadge['agents']): Segment[] => {
  switch (agents) {
    case 'live':
      return [{ text: ' ' }, part(true, 'REAL AGENTS', 'SIMULATED AGENTS')];
    case 'scripted':
      return [{ text: ' ' }, part(false, 'REAL AGENTS', 'SIMULATED AGENTS')];
    case undefined:
      return [];
  }
};

/**
 * Builds the mode's word, then a badge for each part of the demo saying whether it is real or
 * simulated.
 */
export const profileSegments = (profile: ProfileBadge | undefined): Segment[] =>
  profile === undefined
    ? []
    : [
        { bold: true, fg: Palette.white, text: ` ${modeWord(profile)} ` },
        part(profile.github === 'real', 'REAL GITHUB', 'SIMULATED GITHUB'),
        ...ciParts(profile.ci),
        ...agentParts(profile.agents),
        { text: ' ' },
      ];

/**
 * Returns a header's words with the badges of a demo simulated in every part as one.
 */
const shortBadges = (
  parts: readonly Segment[],
  profile: ProfileBadge | undefined,
): readonly Segment[] => {
  const badges = parts.filter(({ text }) => /^ (?:REAL|SIMULATED) /.test(text));
  return profile === undefined || badges.some(({ text }) => text.startsWith(' REAL'))
    ? parts
    : parts.flatMap(segment =>
        segment === badges.at(0)
          ? [{ ...segment, text: ' ALL SIMULATED ' }]
          : badges.includes(segment)
            ? []
            : [segment],
      );
};

/**
 * Returns as many of the first segments as fit a width whole.
 */
const wholeParts = (parts: readonly Segment[], room: number): Segment[] => {
  let used = 0;
  const over = parts.findIndex(({ text }) => {
    used += width(text);
    return used > room;
  });
  return parts.slice(0, over === -1 ? parts.length : over);
};

/**
 * Draws the header row and returns the span it leaves blank between its words and the tab bar.
 */
export const drawHeader = (grid: Grid, ctx: FrameContext): { w: number; x: number } => {
  const product = ctx.state.run?.product ?? '';
  const repository: Segment[] =
    product === '' ? [] : [{ fg: Palette.muted, text: ` repo ${product}  ` }];
  const left: Segment[] =
    ctx.live?.idle === true
      ? [
          { bold: true, text: ' MOTLEY FOOL DEMO ' },
          ...profileSegments(ctx.profile),
          { fg: Palette.amber, text: '  LIVE · waiting for a run to start' },
        ]
      : ctx.live === undefined
        ? [
            { bold: true, text: ' MOTLEY FOOL DEMO ' },
            ...profileSegments(ctx.profile),
            ...repository,
            ...(ctx.mode === undefined ? labelSegments(ctx) : []),
            // A conversation run has no autopilot to be off, so it names no mode.
            ...(ctx.mode === undefined
              ? [
                  { fg: Palette.muted, text: '  TIME-LAPSE ' },
                  { bold: true, fg: Palette.amber, text: `x${Math.round(ctx.factor * ctx.speed)}` },
                ]
              : ctx.conversation === true
                ? [{ text: '  ' }, ...speedSegments(ctx.speed, ctx.previousSpeed ?? null)]
                : speedTag(ctx.mode, ctx.speed, ctx.previousSpeed ?? null)),
            ...(ctx.syncing === true
              ? [{ fg: Palette.muted, text: '  syncing with GitHub' }]
              : [
                  { fg: Palette.muted, text: '  run clock ' },
                  { bold: true, fg: Palette.title, text: clock(ctx.runClock) },
                ]),
          ]
        : [
            { bold: true, text: ' MOTLEY FOOL DEMO ' },
            ...profileSegments(ctx.profile),
            ...repository,
            ctx.live.finished
              ? { bg: Palette.muted, bold: true, fg: Palette.ink, text: ' LIVE · RUN ENDED ' }
              : { bold: true, fg: Palette.red, text: ' ● LIVE ' },
            { fg: Palette.muted, text: '  following ' },
            { fg: Palette.text, text: baseName(ctx.live.path) },
            { fg: Palette.muted, text: '  run clock ' },
            { bold: true, fg: Palette.title, text: clock(ctx.runClock) },
          ];
  const long = tabBar(ctx, false);
  const short = tabBar(ctx, true);
  // The tab bar always shows; the header gives up its product name and time-lapse words first.
  const fits = (parts: Segment[], bar: Segment[]): boolean =>
    segmentsWidth(parts) + segmentsWidth(bar) + 1 <= ctx.cols;
  const lean = left.filter(
    segment =>
      !/TIME-LAPSE|^x\d|following|^ · /.test(segment.text) && segment.text !== ` repo ${product}  `,
  );
  const [head, bar] = fits(left, long)
    ? [left, long]
    : fits(lean, long)
      ? [lean, long]
      : fits(left, short)
        ? [left, short]
        : [wholeParts(shortBadges(lean, ctx.profile), ctx.cols - segmentsWidth(short) - 1), short];
  grid.segments(0, 0, head, ctx.cols - segmentsWidth(bar));
  grid.segments(ctx.cols - segmentsWidth(bar), 0, bar, segmentsWidth(bar));
  const x = segmentsWidth(head) + 2;
  return { w: Math.max(0, ctx.cols - segmentsWidth(bar) - x - 2), x };
};

/**
 * Returns the slow counts the header carries: open work sessions, agents running, pull requests
 * open and merged.
 */
const tabBar = (ctx: FrameContext, short: boolean): Segment[] => {
  const { tree } = ctx.state;
  const sessions = Object.values(tree.nodes).filter(
    node =>
      node.kind === 'session' &&
      node.parent !== null &&
      node.ended === null &&
      node.started <= ctx.display,
  ).length;
  const running = runningAgents(tree, null);
  const prs = Object.values(ctx.state.pullRequests);
  const merged = prs.filter(row => row.merged).length;
  const count = (value: number, word: string, plural = `${word}s`): Segment[] => [
    { bold: true, fg: Palette.text, text: String(value) },
    { fg: Palette.muted, text: ` ${value === 1 ? word : plural}   ` },
  ];
  return [
    ...count(sessions, 'session'),
    ...count(running, short ? 'running' : 'agent running', short ? 'running' : 'agents running'),
    ...count(prs.length - merged, short ? 'open' : 'PR open', short ? 'open' : 'PRs open'),
    ...count(merged, 'merged', 'merged'),
  ];
};

/**
 * The toasts showing now, stacked under the header at the right: each slides in, holds, and fades.
 */
/**
 * Columns a toast takes: an icon, a short title and one line of reason.
 */
const ToastWidth = 34;

/**
 * Renders the newest toasts right-aligned in `area`: boxed where the area has four rows a toast,
 * one tinted line each where it does not.
 */
export const drawToasts = (grid: Grid, ctx: FrameContext, area: Rect): void => {
  if (area.h < 1 || area.w < 20) {
    return;
  }
  const all = liveToasts(ctx.state.activity, ctx.display);
  const boxed = area.h >= 4 * Math.min(2, all.length);
  const count = boxed ? Math.min(2, Math.floor(area.h / 4)) : Math.min(2, area.h);
  const toasts = all.slice(-count).reverse();
  toasts.forEach((toast, index) => {
    // A one-line toast takes the room its words need, within the area; a boxed one stays compact.
    const w = boxed
      ? Math.min(ToastWidth, area.w)
      : Math.min(area.w, Math.max(ToastWidth, width(`${toast.title} · ${toast.text}`) + 5));
    const age = ctx.display - toast.display;
    // A run held at a pause shows it whole rather than caught sliding in or fading.
    const enter = ctx.paused ? 1 : easeOut(age / 0.3);
    const fade = !ctx.paused && age > ToastSeconds - 0.5 ? (age - (ToastSeconds - 0.5)) / 0.5 : 0;
    const x = area.x + area.w - Math.round(w * enter);
    const shown = area.x + area.w - x;
    if (shown <= 0) {
      return;
    }
    const color =
      toast.tone === 'bad' ? Palette.red : toast.tone === 'warn' ? Palette.amber : Palette.green;
    const bg = mix(Palette.background, color, 0.16 * (1 - fade));
    const glyph = toast.tone === 'bad' ? '✗' : toast.tone === 'warn' ? '⚠' : '✓';
    const titleFg = mix(Palette.white, Palette.background, fade);
    const textFg = mix(Palette.text, Palette.background, fade);
    if (!boxed) {
      const y = area.y + index;
      // The rest of the area goes blank, so no word it covers is left cut in half beside the toast.
      grid.put(area.x, y, ' '.repeat(x - area.x));
      grid.put(x, y, ' '.repeat(shown), { bg, bold: false, fg: Palette.text, strike: false });
      grid.segments(
        x + 1,
        y,
        [
          { bg, bold: true, fg: color, text: `${glyph} ` },
          { bg, bold: true, fg: titleFg, text: toast.title },
          // A reason that would be cut is left out: the title stands on its own.
          ...(width(`${toast.title} · ${toast.text}`) + 5 <= w
            ? [{ bg, fg: textFg, text: ` · ${toast.text}` }]
            : []),
        ],
        shown - 2,
      );
      return;
    }
    const y = area.y + index * 4;
    const edge = { bg, fg: mix(color, Palette.background, fade) };
    for (let row = 0; row < 4; row += 1) {
      grid.put(x, y + row, ' '.repeat(shown), { bg, bold: false, fg: Palette.text, strike: false });
    }
    grid.put(x, y, `╭${'─'.repeat(w - 2)}╮`.slice(0, shown), edge);
    grid.put(x, y + 3, `╰${'─'.repeat(w - 2)}╯`.slice(0, shown), edge);
    for (let row = 1; row <= 2; row += 1) {
      grid.put(x, y + row, '│', edge);
      if (shown === w) {
        grid.put(x + w - 1, y + row, '│', edge);
      }
    }
    grid.segments(
      x + 2,
      y + 1,
      [
        { bg, bold: true, fg: color, text: `${glyph} ` },
        { bg, bold: true, fg: titleFg, text: toast.title },
      ],
      Math.min(w, shown) - 4,
    );
    grid.segments(x + 4, y + 2, [{ bg, fg: textFg, text: toast.text }], Math.min(w, shown) - 6);
  });
};

const modeKeys = (mode: 'autonomous' | 'manual'): KeyHint[] => {
  switch (mode) {
    case 'autonomous':
      return [
        ['+ -', 'speed'],
        ['p', 'manual'],
      ];
    case 'manual':
      return [
        ['+ -', 'speed'],
        ['p', 'autonomous'],
        ['x', 'act'],
      ];
  }
};

/**
 * Lists the keys that steer an engine run, or none on a log that only plays back.
 */
const runKeys = (ctx: FrameContext): KeyHint[] =>
  ctx.mode === undefined ? [] : ctx.conversation === true ? [['+ -', 'speed']] : modeKeys(ctx.mode);

/**
 * Returns the screens a run is opened from, outermost first.
 */
const trailBefore = (ctx: FrameContext): readonly 'Conversations'[] =>
  ctx.conversation === true ? ['Conversations'] : [];

/**
 * Draws the footer's left part on the run and live screens: where the desk is, and
 * the keys that work there. A click on the trail goes back one level.
 */
const deskFooter = (
  grid: Grid,
  ctx: FrameContext,
  root: string,
  extra: KeyHint[],
  room = ctx.cols,
): number => {
  const trailed = deskTrail(ctx, root);
  const { crumbs } = trailed;
  const cursor =
    ctx.desk.level === 'grid' && !shownPanels(ctx.cols, ctx.rows).includes(ctx.desk.focus)
      ? `${trailed.cursor} (no room in the grid at this width; → opens it)`
      : trailed.cursor;
  const trail = [...trailBefore(ctx), ...crumbs];
  const keys: KeyHint[] = [...deskKeys(ctx, ctx.conversation), ...extra, ['m', 'menu']];
  // The last keys give way whole where the row is short, so none is cut in the middle of a word.
  const shown = keys.findLastIndex(
    (_key, index) => segmentsWidth(navSegments(trail, cursor, keys.slice(0, index + 1))) <= room,
  );
  const y = ctx.rows - 1;
  const end = grid.segments(0, y, navSegments(trail, cursor, keys.slice(0, shown + 1)), room);
  const trailW = segmentsWidth(navSegments(trail, null, []));
  grid.hit(0, y, trailW, 1, { kind: 'back' }, 'back one level');
  return end;
};

/**
 * The last seek, as a chip that says which way and how far.
 */
const seekChip = (ctx: FrameContext): Segment[] =>
  ctx.desk.seek === null
    ? []
    : [
        {
          bg: Palette.amber,
          bold: true,
          fg: Palette.ink,
          text:
            ` ${ctx.desk.seek.delta < 0 ? '⏪' : '⏩'} ${ctx.desk.seek.delta > 0 ? '+' : '-'}` +
            `${Math.abs(Math.round(ctx.desk.seek.delta))}s `,
        },
        { text: ' ' },
      ];

const drawLiveFooter = (grid: Grid, ctx: FrameContext): void => {
  const y = ctx.rows - 1;
  const used = deskFooter(grid, ctx, 'Live', [
    ['space', ctx.paused ? 'follow again' : 'hold'],
    ...(ctx.live?.recording === true ? [['q', 'stop the run'] as const] : []),
  ]);
  if (ctx.live?.stopping === true) {
    grid.paint(0, y - 2, ctx.cols, { bg: mix(Palette.background, Palette.amber, 0.3) });
    centered(grid, y - 2, [
      { bold: true, fg: Palette.amber, text: '⚠  ' },
      { bold: true, fg: Palette.white, text: 'Stop the run? The agents stop where they are.' },
      { fg: Palette.muted, text: '   y stops it · any other key keeps it running' },
    ]);
  }
  const right: Segment[] = [
    ctx.paused
      ? { bold: true, fg: Palette.amber, text: ' ❚❚ HELD, still reading the log ' }
      : ctx.live?.idle === true
        ? { fg: Palette.amber, text: ' waiting for a run ' }
        : { bold: true, fg: Palette.red, text: ' ● following as it is written ' },
    { fg: Palette.text, text: `${shortClock(ctx.display)} watched ` },
  ];
  const total = segmentsWidth(right);
  if (ctx.cols - total > used) {
    grid.segments(ctx.cols - total, y, right, total);
    // The pointer's hint stops short of the status, as it does on the replay's footer.
    grid.footerRight = ctx.cols - total;
  }
};

export const drawFooter = (grid: Grid, ctx: FrameContext): void => {
  if (ctx.live !== undefined && ctx.halt === undefined) {
    drawLiveFooter(grid, ctx);
    return;
  }
  const y = ctx.rows - 1;
  const wide = ctx.cols >= 140;
  const chipsFit = ctx.cols >= 180 || ctx.show.active !== 'run';
  const { show } = ctx;
  const chips: Segment[] = [];
  show.segments.forEach((segment, index) => {
    if (index > 0) {
      chips.push({ fg: Palette.faint, text: ' ▸ ' });
    }
    chips.push(
      segment.id === show.active
        ? { bold: true, fg: Palette.title, text: segment.name }
        : { fg: Palette.faint, text: segment.name },
    );
  });
  const barW = wide ? 14 : 10;
  const fraction = show.duration > 0 ? Math.min(1, show.at / show.duration) : 0;
  const filled = Math.round(fraction * barW);
  const status = ctx.paused ? ' ❚❚ PAUSED ' : ` ▶ ${ctx.speed === 1 ? '' : `x${ctx.speed} `}`;
  const right: Segment[] = [
    ...(wide && chipsFit ? chips : []),
    ...seekChip(ctx),
    { bold: true, fg: ctx.paused ? Palette.amber : Palette.green, text: status },
    ...(show.duration > 0
      ? [
          { fg: Palette.text, text: `${shortClock(show.at)} / ${shortClock(show.duration)} ` },
          { fg: Palette.accent, text: '━'.repeat(filled) },
          { fg: Palette.faint, text: '─'.repeat(barW - filled) },
          { text: ' ' },
        ]
      : [{ fg: Palette.text, text: `${shortClock(show.at)} ` }]),
  ];
  // A run with no known end (duration 0, as an engine run under way) never reads as finished.
  if (ctx.show.duration > 0 && ctx.show.at >= ctx.show.duration && ctx.desk.level === 'grid') {
    /* The run has played out and stays on its last frame; the footer says what can happen next.
       An engine run plays once: it has no replay to offer. */
    const trail = [...trailBefore(ctx), 'Run', 'Finished'];
    const parts = navSegments(trail, null, [
      ...(ctx.conversation === true ? [['tab ←', 'conversations'] as const] : []),
      ...(ctx.mode === undefined ? [['r', 'replay'] as const] : []),
      ['→', 'look closer'],
      ['m', 'menu'],
      ['?', 'keys'],
    ]);
    grid.segments(0, y, parts, ctx.cols);
    if (ctx.conversation === true) {
      grid.hit(
        0,
        y,
        segmentsWidth(navSegments(trail, null, [])),
        1,
        { kind: 'back' },
        'back to the conversations',
      );
    }
  } else if (ctx.halt === undefined) {
    deskFooter(
      grid,
      ctx,
      'Run',
      [['space', ctx.paused ? 'play' : 'pause'], ...runKeys(ctx)],
      ctx.cols - segmentsWidth(right) - 1,
    );
  } else {
    // A pause point names the moment and how to show it on GitHub, in place of the trail.
    const keys: Segment[] = [
      ...(ctx.halt.pr === null ? [] : openKey(ctx.profile?.github)),
      { fg: Palette.faint, text: ' · ' },
      { bold: true, fg: Palette.title, text: 'space' },
      { fg: Palette.muted, text: ' resume' },
      ...(isOpen(ctx.desk)
        ? [
            { fg: Palette.faint, text: ' · ' },
            { bold: true, fg: Palette.title, text: '←' },
            { fg: Palette.muted, text: ' back' },
          ]
        : []),
    ];
    grid.segments(
      0,
      y,
      [{ bold: true, fg: Palette.amber, text: ` ⏸ Paused: ${ctx.halt.reason}` }, ...keys],
      ctx.cols,
    );
    if (ctx.live !== undefined) {
      return;
    }
  }

  const total = segmentsWidth(right);
  const x = ctx.cols - total;
  if (x > 0) {
    grid.put(x - 1, y, ' ');
    grid.segments(x, y, right, total);
    grid.footerRight = x;
  }
  if (x > 0 && show.duration > 0) {
    grid.hit(
      ctx.cols - 1 - barW,
      y,
      barW,
      1,
      { kind: 'seek', w: barW, x: ctx.cols - 1 - barW },
      'click to jump there in the run',
    );
  }
};

/**
 * Lights the part of the frame under the pointer and names what a click on it does, at the footer's
 * left.
 */
export const drawHover = (grid: Grid, hover: null | { x: number; y: number }): void => {
  if (hover === null) {
    return;
  }
  const target = grid.targetAt(hover.x, hover.y);
  if (target === undefined) {
    return;
  }
  if (target.action.kind !== 'panel') {
    for (let row = 0; row < target.h; row += 1) {
      grid.paint(target.x, target.y + row, target.w, { bg: Palette.band });
    }
  }
  const y = grid.rows - 1;
  const room = Math.min(grid.cols, (grid.footerRight ?? grid.cols - 30) - 1);
  if (room < 20) {
    return;
  }
  grid.put(0, y, ' '.repeat(room), {});
  grid.segments(
    0,
    y,
    [
      { bold: true, fg: Palette.accent, text: ' 🖱 ' },
      { bold: true, fg: Palette.title, text: target.hint },
      { fg: Palette.faint, text: '   ⌥ drag selects text' },
    ],
    room,
  );
};

const ToneBar: Record<string, string> = {
  bad: Palette.fail,
  good: Palette.green,
  info: Palette.accent,
  warn: Palette.amber,
};

/**
 * The one plain-English line that says what is happening, on a tinted band.
 */
export const drawCaption = (grid: Grid, ctx: FrameContext, y: number, h: number): void => {
  const caption = currentCaption(ctx.state);
  for (let row = 0; row < h; row += 1) {
    grid.paint(0, y + row, ctx.cols, { bg: Palette.band });
  }
  if (caption === null) {
    return;
  }
  const age = Math.max(0, ctx.display - caption.display);
  const tone = ToneBar[caption.tone] ?? Palette.accent;
  const middle = y + Math.floor(h / 2);
  const rise = Math.min(1, age / 0.35);
  const text = caption.text;
  const total = width(text) + 4;
  const x = Math.max(2, Math.floor((ctx.cols - total) / 2));
  for (let row = 0; row < h; row += 1) {
    grid.put(0, y + row, '▌', { bg: Palette.band, fg: tone });
    grid.put(ctx.cols - 1, y + row, '▐', { bg: Palette.band, fg: tone });
  }
  const glow = age < 0.9 ? mix(Palette.band, tone, 0.28 * (1 - age / 0.9)) : Palette.band;
  if (age < 0.9) {
    for (let row = 0; row < h; row += 1) {
      grid.paint(1, y + row, ctx.cols - 2, { bg: glow });
    }
  }
  grid.segments(
    x,
    middle,
    [
      { bg: glow, bold: true, fg: tone, text: '▍ ' },
      { bg: glow, bold: true, fg: mix(Palette.muted, Palette.white, rise), text },
      { bg: glow, text: '  ' },
    ],
    ctx.cols - x - 2,
  );
};

export const drawTooSmall = (
  cols: number,
  rows: number,
  needCols: number,
  needRows: number,
): Grid => {
  const grid = new Grid(Math.max(1, cols), Math.max(1, rows));
  const lines: Segment[][] = [
    [{ bold: true, text: 'MOTLEY FOOL DEMO' }],
    [],
    [{ bold: true, fg: Palette.amber, text: 'This terminal is too small to draw the demo.' }],
    [
      {
        fg: Palette.text,
        text:
          `It is ${cols} columns by ${rows} rows, ` +
          `and needs at least ${needCols} by ${needRows}.`,
      },
    ],
    [{ fg: Palette.muted, text: 'Make the window larger or the font smaller.' }],
  ];
  const top = Math.max(0, Math.floor((rows - lines.length) / 2));
  lines.forEach((line, index) => {
    if (top + index < rows) {
      centered(grid, top + index, line, 0, grid.cols);
    }
  });
  return grid;
};

/**
 * Renders the list of keys over the screen: every key at the desk's level, then the ones that work
 * everywhere.
 */
export const drawHelp = (
  grid: Grid,
  help: { keys: KeyHint[]; title: string },
  note: null | string = null,
): void => {
  const keyW = Math.max(...help.keys.map(([name]) => width(name))) + 3;
  const w = Math.min(
    grid.cols - 4,
    Math.max(
      width(note ?? '') + 6,
      Math.max(...help.keys.map(([, does]) => width(does))) + keyW + 6,
    ),
  );
  const top = note === null ? 0 : 2;
  const h = help.keys.length + 4 + top;
  const x = Math.floor((grid.cols - w) / 2);
  const y = Math.max(1, Math.floor((grid.rows - h) / 2));
  grid.clear({ h, w, x, y }, Palette.background);
  panel(grid, { h, w, x, y }, [
    { bold: true, fg: Palette.amber, text: `KEYS · ${help.title.toUpperCase()}` },
  ]);
  if (note !== null) {
    grid.put(x + 3, y + 2, note.slice(0, w - 6), { fg: Palette.amber });
  }
  help.keys.forEach(([name, does], index) => {
    grid.put(x + 3, y + 2 + top + index, name, { bold: true, fg: Palette.amber });
    grid.put(x + 3 + keyW, y + 2 + top + index, does.slice(0, w - keyW - 6), { fg: Palette.text });
  });
  grid.put(x + w - 22, y + h - 1, ' ? ← or esc closes ', { fg: Palette.muted });
};
