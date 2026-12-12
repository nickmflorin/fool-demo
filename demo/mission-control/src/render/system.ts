import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment } from './grid.ts';
import type { AgentRow, BoardState, SystemEntry } from '../state.ts';

import { baseName, checkLabel } from '../state.ts';

import { panel } from './chrome.ts';
import { clip, fit, width, wrap } from './grid.ts';
import {
  developerColor,
  developerName,
  KindGlyph,
  mix,
  Palette,
  pulse,
  SpinnerFrames,
} from './theme.ts';

/**
 * How long a finished entry stays in the top zone, showing its outcome, before it joins the history below.
 */
const SettleSeconds = 1.5;
/**
 * A guess at how long one rule takes to read, used only to let the held bar creep between ticks.
 */
const RuleSeconds = 0.8;
const BadgeWidth = 13;
const MarkerWidth = 5;

interface Item {
  active: boolean;
  changed: number;
  entries: SystemEntry[];
  id: number;
  kind: 'checks' | 'entry' | 'gate';
  started: number;
}

interface Badge {
  color: string;
  /**
   * A filled badge marks the moments worth looking at: a block, a failure, a refusal, a collision, a merge.
   */
  filled: boolean;
  icon: string;
  label: string;
}

const spinner = (display: number, offset = 0): string =>
  SpinnerFrames[Math.floor(display * 12 + offset) % SpinnerFrames.length]!;

/**
 * Folds each agent's consecutive checks into one item, so a run of checks reads as one line that fills in.
 */
const buildItems = (state: BoardState): Item[] => {
  const items: Item[] = [];
  const open = new Map<string, Item>();
  for (let index = state.system.length - 1; index >= 0; index -= 1) {
    const entry = state.system[index]!;
    if (entry.kind === 'check' && entry.agentId !== null) {
      const group = open.get(entry.agentId);
      if (group !== undefined && group.entries.length < 6) {
        group.entries.push(entry);
        continue;
      }
      const item: Item = {
        active: false,
        changed: 0,
        entries: [entry],
        id: entry.id,
        kind: 'checks',
        started: entry.startedDisplay,
      };
      open.set(entry.agentId, item);
      items.push(item);
      continue;
    }
    if (entry.agentId !== null) {
      open.delete(entry.agentId);
    }
    items.push({
      active: false,
      changed: 0,
      entries: [entry],
      id: entry.id,
      kind: entry.kind === 'gate' ? 'gate' : 'entry',
      started: entry.startedDisplay,
    });
  }
  for (const item of items) {
    item.active = item.entries.some(entry => entry.state === 'active');
    item.changed = Math.max(...item.entries.map(entry => entry.changedDisplay));
  }
  return items;
};

const entryBadge = (entry: SystemEntry, display: number): Badge => {
  const active = entry.state === 'active';
  switch (entry.kind) {
    case 'check':
      return active
        ? {
            color: Palette.accent,
            filled: false,
            icon: spinner(display, entry.id),
            label: 'CHECKING',
          }
        : entry.state === 'bad'
          ? { color: Palette.fail, filled: true, icon: '✗', label: 'FAILED' }
          : { color: Palette.green, filled: false, icon: '✓', label: 'PASSED' };
    case 'code':
      return active
        ? { color: Palette.amber, filled: true, icon: '◆', label: 'FINDING' }
        : { color: Palette.green, filled: false, icon: '✓', label: 'FIXED' };
    case 'conflict':
      return active
        ? { color: Palette.amber, filled: true, icon: '↯', label: 'COLLISION' }
        : { color: Palette.green, filled: false, icon: '✓', label: 'UNTANGLED' };
    case 'fix':
      return entry.tag === 'declined'
        ? { color: Palette.violet, filled: false, icon: '↶', label: 'DECLINED' }
        : entry.tag === 'answered'
          ? { color: Palette.green, filled: false, icon: '✓', label: 'ANSWERED' }
          : { color: Palette.green, filled: false, icon: '✚', label: 'REPAIRED' };
    case 'gate':
      return active
        ? { color: Palette.amber, filled: true, icon: '▣', label: 'BLOCKED' }
        : { color: Palette.green, filled: false, icon: '✓', label: 'UNBLOCKED' };
    case 'guard':
      return entry.state === 'bad'
        ? { color: Palette.fail, filled: true, icon: '⊘', label: 'REFUSED' }
        : { color: Palette.amber, filled: false, icon: '⊘', label: 'HELD' };
    case 'merge':
      return { color: Palette.green, filled: true, icon: '✦', label: 'SHIPPED' };
    case 'rebase':
      return active
        ? {
            color: Palette.accent,
            filled: false,
            icon: spinner(display, entry.id),
            label: 'REBASING',
          }
        : entry.state === 'bad'
          ? { color: Palette.fail, filled: true, icon: '✗', label: 'STOPPED' }
          : entry.state === 'warn'
            ? { color: Palette.amber, filled: false, icon: '!', label: 'BEHIND' }
            : entry.state === 'info'
              ? { color: Palette.accent, filled: false, icon: '↻', label: 'MOVED' }
              : { color: Palette.green, filled: false, icon: '↻', label: 'REBASED' };
    case 'review':
      return entry.state === 'good'
        ? { color: Palette.green, filled: false, icon: '◆', label: 'APPROVED' }
        : { color: Palette.violet, filled: false, icon: '◆', label: 'REVIEWED' };
    case 'unattended':
      return { color: Palette.teal, filled: false, icon: '◐', label: 'HANDS OFF' };
  }
};

const itemBadge = (item: Item, display: number): Badge => {
  if (item.kind !== 'checks') {
    return entryBadge(item.entries[0]!, display);
  }
  if (item.active) {
    return {
      color: Palette.accent,
      filled: false,
      icon: spinner(display, item.id),
      label: 'CHECKING',
    };
  }
  if (item.entries.some(entry => entry.state === 'bad')) {
    return { color: Palette.fail, filled: true, icon: '✗', label: 'FAILED' };
  }
  return { color: Palette.green, filled: false, icon: '✓', label: 'PASSED' };
};

const drawBadge = (
  grid: Grid,
  x: number,
  y: number,
  badge: Badge,
  fade: number,
  hot: number,
): void => {
  const text = fit(` ${badge.icon} ${badge.label}`, BadgeWidth - 1);
  if (badge.filled) {
    const bg = mix(mix(badge.color, Palette.white, hot * 0.35), Palette.background, fade * 0.72);
    const fg = badge.color === Palette.fail ? Palette.white : Palette.ink;
    grid.put(x, y, text, { bg, bold: true, fg: mix(fg, Palette.background, fade * 0.3) });
    return;
  }
  grid.put(x, y, text, { bold: fade < 0.3, fg: mix(badge.color, Palette.faint, fade * 0.75) });
};

const agentOf = (state: BoardState, entry: SystemEntry): AgentRow | undefined =>
  entry.agentId === null ? undefined : state.agents.find(agent => agent.id === entry.agentId);

/**
 * The agent's shape in its developer's color, and the change it is on.
 */
const drawMarker = (
  grid: Grid,
  ctx: FrameContext,
  x: number,
  y: number,
  entry: SystemEntry,
  fade: number,
): void => {
  const { state } = ctx;
  const agent = agentOf(state, entry);
  const number = entry.pullRequest ?? agent?.pullRequest ?? null;
  const row = number === null ? undefined : state.pullRequests[number];
  const owner = agent?.developer ?? row?.author ?? '';
  const color = mix(
    owner === '' ? Palette.muted : developerColor(state, owner),
    Palette.faint,
    fade * 0.6,
  );
  if (agent !== undefined) {
    grid.put(x, y, KindGlyph[agent.kind], { bold: true, fg: color });
  }
  const target =
    number === null
      ? agent !== undefined && agent.issue !== null
        ? `i${agent.issue}`
        : ''
      : `#${number}`;
  grid.put(x + 2, y, fit(target, MarkerWidth - 2), { bold: fade < 0.3, fg: color });
};

const gateRead = (entry: SystemEntry): number =>
  (entry.rules ?? []).filter(rule => rule.readDisplay !== null).length;

const gateFraction = (entry: SystemEntry, display: number): number => {
  const rules = entry.rules ?? [];
  if (rules.length === 0 || entry.state !== 'active') {
    return 1;
  }
  const read = gateRead(entry);
  const last = Math.max(entry.startedDisplay, ...rules.map(rule => rule.readDisplay ?? 0));
  const creep = Math.min(0.85, Math.max(0, (display - last) / RuleSeconds));
  return Math.min(1, (read + creep) / rules.length);
};

const gateSentence = (entry: SystemEntry): string => {
  const total = entry.rules?.length ?? 0;
  const file = baseName(entry.file ?? '');
  return entry.state === 'active'
    ? `Blocked itself: must read ${total} rule${total === 1 ? '' : 's'} before writing ${file}`
    : `Unblocked: ${total} rule${total === 1 ? '' : 's'} read, now writing ${file}`;
};

const bar = (size: number, fraction: number, color: string, track: string): Segment[] => {
  const filled = Math.round(Math.min(1, Math.max(0, fraction)) * size);
  return [
    { fg: color, text: '█'.repeat(filled) },
    { fg: track, text: '░'.repeat(size - filled) },
  ];
};

/**
 * The rules of a gate as chips, wrapped over as many rows as they need, each ticking off as it is read.
 */
const ruleChips = (entry: SystemEntry, display: number, room: number): Segment[][] => {
  const rules = entry.rules ?? [];
  const current =
    entry.state === 'active' ? rules.findIndex(rule => rule.readDisplay === null) : -1;
  const rows: Segment[][] = [[]];
  let used = 0;
  rules.forEach((rule, index) => {
    const reading = index === current;
    const title = clip(rule.title, room - (reading ? 11 : 2));
    const size = width(title) + (reading ? 11 : 2) + 3;
    if (used > 0 && used + size - 3 > room) {
      rows.push([]);
      used = 0;
    }
    const row = rows[rows.length - 1]!;
    used += size;
    if (rule.readDisplay !== null) {
      const fresh = display - rule.readDisplay < 0.5;
      row.push(
        { bold: true, fg: Palette.green, text: '✓ ' },
        { bold: fresh, fg: fresh ? Palette.white : Palette.muted, text: `${title}   ` },
      );
    } else if (reading) {
      row.push(
        { bold: true, fg: Palette.amber, text: `${spinner(display, index)} ` },
        { bold: true, fg: Palette.white, text: `Reading: ${title}   ` },
      );
    } else {
      row.push({ fg: Palette.faint, text: '· ' }, { fg: Palette.faint, text: `${title}   ` });
    }
  });
  return rows;
};

const checkChips = (item: Item, display: number, room: number, fade: number): Segment[] => {
  const dim = (color: string): string => mix(color, Palette.faint, fade * 0.7);
  const chip = (entry: SystemEntry): Segment[] => {
    const label = checkLabel(entry.check ?? 'tests');
    if (entry.state === 'active') {
      return [
        { bold: true, fg: Palette.white, text: `${label} ` },
        { bold: true, fg: Palette.accent, text: `${spinner(display, entry.id)} running` },
      ];
    }
    if (entry.state === 'bad') {
      return [
        { bold: true, fg: dim(Palette.fail), text: '✗ ' },
        { bold: fade < 0.3, fg: dim(fade < 0.3 ? '#fca5a5' : Palette.fail), text: entry.text },
      ];
    }
    return [
      { fg: dim(Palette.text), text: `${label} ` },
      { bold: true, fg: dim(Palette.green), text: '✓' },
      ...(entry.detail === undefined || entry.check !== 'tests'
        ? []
        : [{ fg: dim(Palette.muted), text: ` ${entry.detail}` }]),
    ];
  };
  const size = (parts: Segment[]): number => parts.reduce((sum, part) => sum + width(part.text), 0);
  const chips = item.entries.map(chip);
  let from = 0;
  const total = (): number =>
    chips.slice(from).reduce((sum, parts) => sum + size(parts) + 3, 0) + (from > 0 ? 2 : 0);
  while (from < chips.length - 1 && total() > room) {
    from += 1;
  }
  const out: Segment[] = from > 0 ? [{ fg: Palette.faint, text: '… ' }] : [];
  chips.slice(from).forEach((parts, index) => {
    if (index > 0) {
      out.push({ text: '   ' });
    }
    out.push(...parts);
  });
  return out;
};

const shuttle = (display: number, size: number, color: string): Segment[] => {
  const head = Math.floor((display * 14) % (size + 4)) - 2;
  const parts: Segment[] = [];
  for (let index = 0; index < size; index += 1) {
    const near = Math.abs(index - head);
    parts.push({ fg: near <= 1 ? color : Palette.rail, text: near <= 1 ? '▰' : '▱' });
  }
  return parts;
};

const rowTint = (grid: Grid, rect: Rect, y: number, color: string, amount: number): void => {
  if (amount <= 0) {
    return;
  }
  grid.paint(rect.x + 1, y, rect.w - 2, { bg: mix(Palette.background, color, amount) });
};

const drawItem = (
  grid: Grid,
  ctx: FrameContext,
  rect: Rect,
  y: number,
  item: Item,
  rows: number,
  fade: number,
): void => {
  const { display } = ctx;
  const entry = item.entries[item.entries.length - 1]!;
  const badge = itemBadge(item, display);
  const x = rect.x + 2;
  const textX = x + BadgeWidth + MarkerWidth + 1;
  const room = rect.x + rect.w - 2 - textX;
  const fresh = Math.max(0, 1 - (display - item.changed) / 0.6);
  for (let row = 0; row < rows; row += 1) {
    rowTint(grid, rect, y + row, badge.color, fresh * 0.22);
  }
  drawBadge(grid, x, y, badge, fade, item.active ? pulse(display, 2.5) : fresh);
  drawMarker(grid, ctx, x + BadgeWidth, y, entry, fade);
  const textColor = item.active ? Palette.white : mix(Palette.text, Palette.faint, fade * 0.8);

  if (item.kind === 'gate') {
    const total = entry.rules?.length ?? 0;
    const read = gateRead(entry);
    const held = entry.state === 'active';
    const color = held ? Palette.amber : Palette.green;
    if (rows >= 3) {
      grid.put(textX, y, fit(gateSentence(entry), room), { bold: true, fg: Palette.white });
      grid.put(rect.x + 1, y, held ? '▍' : ' ', { fg: Palette.amber });
      const note = held ? ' · writing locked' : ' · released';
      const size = Math.max(8, Math.min(30, room - 22 - width(note)));
      grid.segments(
        textX,
        y + 1,
        [
          { bold: true, fg: color, text: held ? '▣ ' : '▢ ' },
          ...bar(size, gateFraction(entry, display), color, Palette.rail),
          {
            bold: true,
            fg: held ? Palette.text : Palette.green,
            text: `  ${read} of ${total} rules read`,
          },
          { fg: held ? Palette.muted : Palette.green, text: note },
        ],
        room,
      );
      ruleChips(entry, display, room)
        .slice(0, rows - 2)
        .forEach((chips, index) => grid.segments(textX, y + 2 + index, chips, room));
      return;
    }
    if (held) {
      const current = (entry.rules ?? []).find(rule => rule.readDisplay === null);
      const size = 10;
      const text = `Reading ${current === undefined ? 'the rules' : `"${current.title}"`} to unlock ${baseName(entry.file ?? '')}`;
      grid.put(textX, y, fit(text, room - size - 8), { bold: true, fg: textColor });
      grid.segments(
        rect.x + rect.w - 2 - size - 6,
        y,
        [
          ...bar(size, gateFraction(entry, display), color, Palette.rail),
          { bold: true, fg: Palette.text, text: ` ${read}/${total}` },
        ],
        size + 6,
      );
      return;
    }
    grid.put(textX, y, fit(gateSentence(entry), room), { fg: textColor });
    return;
  }

  if (item.kind === 'checks') {
    grid.segments(textX, y, checkChips(item, display, room, fade), room);
    return;
  }

  const working = entry.state === 'active' && (entry.kind === 'check' || entry.kind === 'rebase');
  const tail = working ? 9 : 0;
  grid.put(textX, y, fit(entry.text, room - tail), {
    bold: item.active || fade < 0.15,
    fg: entry.state === 'bad' && fade < 0.3 ? '#fca5a5' : textColor,
  });
  if (working) {
    grid.segments(rect.x + rect.w - 2 - 8, y, shuttle(display, 8, badge.color), 8);
  }
};

const zoneRule = (
  grid: Grid,
  rect: Rect,
  y: number,
  label: string,
  note: string,
  color: string,
): void => {
  const x = rect.x + 2;
  const w = rect.w - 4;
  grid.put(x, y, '─'.repeat(w), { fg: Palette.panel });
  const end = grid.segments(x, y, [{ bold: true, fg: color, text: `${label} ` }], w);
  if (note !== '') {
    grid.segments(end, y, [{ fg: Palette.faint, text: `${note} ` }], w - (end - x));
  }
};

const drawStats = (grid: Grid, ctx: FrameContext, rect: Rect, y: number): void => {
  const stats = ctx.state.systemStats;
  const stat = (icon: string, value: number, label: string, color: string): Segment[] => [
    { bold: true, fg: color, text: `${icon} ` },
    { bold: true, fg: Palette.white, text: String(value) },
    { fg: Palette.muted, text: ` ${label}   ` },
  ];
  const all = [
    stat('▣', stats.holds, stats.holds === 1 ? 'block' : 'blocks', Palette.amber),
    stat('✓', stats.rulesTicked, 'rules read first', Palette.green),
    stat(
      '✗',
      stats.checksFailed,
      stats.checksFailed === 1 ? 'problem caught' : 'problems caught',
      Palette.fail,
    ),
    stat('✚', stats.repairs, stats.repairs === 1 ? 'self-repair' : 'self-repairs', Palette.green),
    stat('⊘', stats.refusals, 'refused', Palette.fail),
    stat('◐', stats.unattended, 'unprompted', Palette.teal),
  ];
  const room = rect.w - 4;
  const size = (parts: Segment[]): number => parts.reduce((sum, part) => sum + width(part.text), 0);
  const shown: Segment[] = [];
  for (const parts of all) {
    if (size(shown) + size(parts) - 3 > room) {
      break;
    }
    shown.push(...parts);
  }
  grid.segments(rect.x + 2, y, shown, room);
};

/**
 * What the system itself is doing, in plain sentences: in progress on top, what just happened below.
 */
const PromptTypeRate = 38;
const PromptLingerSeconds = 9;

/**
 * Fills the in-progress zone while nothing runs. Before the run starts it says what is waiting; once someone types, it
 * types their sentence out, so the one thing a person did is the thing on screen.
 */
const drawIdle = (grid: Grid, ctx: FrameContext, rect: Rect, top: number, rows: number): number => {
  const { display, state } = ctx;
  const x = rect.x + 2 + BadgeWidth;
  const w = rect.x + rect.w - 2 - x;
  const last = state.prompts[state.prompts.length - 1];
  const fresh =
    state.agentsLaunched === 0 ||
    (last !== undefined && display - last.display < PromptLingerSeconds);
  if (!fresh) {
    grid.put(x, top, fit('Waiting for the next thing to do', w), { fg: Palette.faint });
    return top + 1;
  }
  const lines: Segment[][] = [];
  const cursor = pulse(display, 2) > 0.4 ? '▌' : ' ';
  if (last === undefined) {
    const ready = Object.values(state.issues).filter(
      issue => issue.state === 'open' && issue.labels.includes('ready'),
    ).length;
    const open = Object.values(state.pullRequests).filter(row => !row.merged);
    const failing = open.filter(row => row.checks === 'failing').length;
    lines.push([
      { bold: true, fg: Palette.text, text: '⌨  Waiting for one typed sentence' },
      { fg: Palette.you, text: cursor },
    ]);
    if (ready + open.length > 0) {
      lines.push([
        {
          fg: Palette.muted,
          text: `   ${ready} task${ready === 1 ? '' : 's'} ready to build · ${open.length} change${open.length === 1 ? '' : 's'} open${failing > 0 ? `, ${failing} failing its tests` : ''}`,
        },
      ]);
    }
  } else {
    for (const prompt of state.prompts.slice(-Math.max(1, Math.floor(rows / 3)))) {
      const color = developerColor(state, prompt.author);
      const age = display - prompt.display;
      const shown = Math.floor(Math.max(0, age) * PromptTypeRate);
      const text = Array.from(`“${prompt.text}”`);
      const typing = shown < text.length;
      lines.push([
        { bold: true, fg: color, text: '⌨  ' },
        { bold: true, fg: color, text: developerName(state, prompt.author) },
        { fg: Palette.muted, text: ' typed one sentence:' },
      ]);
      const body = wrap(text.slice(0, shown).join(''), w - 3);
      body.forEach((line, index) => {
        lines.push([
          { bold: true, fg: Palette.white, text: `   ${line}` },
          ...(typing && index === body.length - 1 ? [{ fg: color, text: cursor }] : []),
        ]);
      });
      if (!typing && prompt === last) {
        lines.push([{ fg: Palette.muted, text: '   then took their hands off the keyboard' }]);
      }
    }
  }
  const visible = lines.slice(-rows);
  visible.forEach((line, index) => grid.segments(x, top + index, line, w));
  return top + visible.length;
};

export const drawSystem = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  const { display, state } = ctx;
  const items = buildItems(state);
  const live = items
    .filter(
      item =>
        item.active || (item.changed > item.started && display - item.changed < SettleSeconds),
    )
    .sort((a, b) => b.started - a.started || b.id - a.id);
  const liveIds = new Set(live.map(item => item.id));
  const settled = items
    .filter(item => !liveIds.has(item.id))
    .sort((a, b) => b.changed - a.changed || b.id - a.id);

  const working = live.filter(item => item.active).length;
  panel(grid, rect, [
    { bold: true, fg: Palette.title, text: 'THE SYSTEM AT WORK' },
    { fg: Palette.muted, text: '  what it is doing right now, with nobody at the keyboard' },
  ]);
  const top = rect.y + 1;
  const bottom = rect.y + rect.h - 2;
  drawStats(grid, ctx, rect, bottom);
  grid.put(rect.x + 1, bottom - 1, '─'.repeat(rect.w - 2), { fg: Palette.panel });
  const available = bottom - 1 - top;
  if (available < 4) {
    return;
  }

  let y = top;
  zoneRule(
    grid,
    rect,
    y,
    'IN PROGRESS',
    working === 0
      ? '· settling'
      : working === 1
        ? '· 1 thing running'
        : `· ${working} things at once`,
    working === 0 ? Palette.faint : Palette.amber,
  );
  y += 1;
  const liveBudget = Math.max(3, Math.min(available - 5, Math.floor(available * 0.62)));
  let expanded = 0;
  let used = 0;
  let hidden = 0;
  const chipRoom = rect.w - 4 - BadgeWidth - MarkerWidth - 1;
  for (const item of live) {
    const wants =
      item.kind === 'gate' && expanded < 2
        ? 2 + Math.min(2, ruleChips(item.entries[0]!, display, chipRoom).length)
        : 1;
    const rows = used + wants <= liveBudget ? wants : used + 1 <= liveBudget ? 1 : 0;
    if (rows === 0) {
      hidden += 1;
      continue;
    }
    if (rows >= 3) {
      expanded += 1;
    }
    drawItem(grid, ctx, rect, y, item, rows, 0);
    y += rows;
    used += rows;
  }
  if (live.length === 0) {
    y = drawIdle(grid, ctx, rect, y, Math.max(1, liveBudget));
  }
  if (hidden > 0) {
    // Redrawn with the count of what did not fit, in place of a chip that could cover the note.
    zoneRule(
      grid,
      rect,
      top,
      'IN PROGRESS',
      `· ${working} at once, ${hidden} not shown`,
      Palette.amber,
    );
  }

  zoneRule(grid, rect, y, 'JUST HAPPENED', '', Palette.muted);
  y += 1;
  const room = bottom - 1 - y;
  settled.slice(0, Math.max(0, room)).forEach((item, index) => {
    const fade = room <= 1 ? 0 : Math.min(1, index / (room + 1));
    drawItem(grid, ctx, rect, y + index, item, 1, fade);
  });
};
