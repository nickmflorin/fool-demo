import type { Rect } from './effects.ts';
import type { Segment } from './grid.ts';
import type { StatusLine } from '../control/contract.ts';
import type { EditorField, RunProfile } from '../profiles.ts';
import type { Scenario } from '../scenarios.ts';

import { EditorFields, fieldValue, profileChips } from '../profiles.ts';
import { plural } from '../words.ts';

import { centered, drawTooSmall, panel, profileSegments, segmentsWidth } from './chrome.ts';
import { MinColumns, MinRows } from './context.ts';
import { fit, Grid } from './grid.ts';
import { mix, Palette, SpinnerFrames } from './theme.ts';

export interface MenuItem {
  hint: string;
  id: 'live' | 'profile' | 'quit' | 'reset' | 'run' | 'seed';
  key: string;
  label: string;
}

export const MenuItems: MenuItem[] = [
  { hint: 'put the board in its starting state', id: 'seed', key: 'S', label: 'Seed the demo' },
  { hint: 'take away everything the demo made', id: 'reset', key: 'R', label: 'Reset the demo' },
  { hint: 'play it, full screen', id: 'run', key: 'D', label: 'Run the demo' },
  { hint: 'follow a run log as it is written', id: 'live', key: 'L', label: 'Watch a live run' },
  { hint: 'what is simulated and what is real', id: 'profile', key: 'P', label: 'Run profile' },
  { hint: '', id: 'quit', key: 'Q', label: 'Quit' },
];

export interface HomeModel {
  checking: boolean;
  /**
   * Set while the list of scenarios is open, to the row the cursor is on.
   */
  choosing: null | number;
  cols: number;
  control: { name: string; standIn: boolean };
  /**
   * Set while a new profile is being written.
   */
  editing: null | { field: number; profile: RunProfile };
  /**
   * Whether the mouse is on; null where the terminal reports no mouse.
   */
  mouse?: boolean | null;
  notice: string;
  /**
   * Set while the profile picker is open, to the row the cursor is on.
   */
  picking: null | number;
  /**
   * The active run profile, and every profile the picker offers.
   */
  profile: RunProfile;
  profiles: RunProfile[];
  rows: number;
  scenarios: Scenario[];
  selected: number;
  status: null | StatusLine;
  /**
   * Why the last status read failed; empty when it did not.
   */
  statusError?: string;
  /**
   * Seconds since the screen opened, for the animation.
   */
  time: number;
}

/**
 * Words wrapped into lines no wider than `room`.
 */
const wrapText = (text: string, room: number): string[] =>
  text
    .split(/\s+/)
    .filter(word => word !== '')
    .reduce<string[]>((lines, word) => {
      const last = lines.at(-1);
      return last !== undefined && last.length + 1 + word.length <= room
        ? [...lines.slice(0, -1), `${last} ${word}`]
        : [...lines, word];
    }, []);

/**
 * A profile's chips, most telling first, wrapped onto as many lines as they need.
 */
const chipLines = (profile: RunProfile, room: number): Segment[][] =>
  profileChips(profile).reduce<{ lines: Segment[][]; used: number }>(
    ({ lines, used }, chip) => {
      const size = chip.label.length + 3;
      const parts: Segment[] = [
        {
          bg: chip.real ? mix(Palette.fail, Palette.background, 0.35) : Palette.panel,
          bold: chip.real,
          fg: chip.real ? Palette.white : Palette.text,
          text: ` ${chip.label} `,
        },
        { text: ' ' },
      ];
      return used + size > room && lines.length > 0
        ? { lines: [...lines, parts], used: size }
        : {
            lines: [...lines.slice(0, -1), [...(lines.at(-1) ?? []), ...parts]],
            used: used + size,
          };
    },
    { lines: [], used: 0 },
  ).lines;

/**
 * Returns how a profile lays out in the picker: its description and chip lines, two of each at
 * most, and the rows it takes with its name and the gap after it.
 */
const profileShape = (
  profile: RunProfile,
  room: number,
): { chips: Segment[][]; description: string[]; rows: number } => {
  const description = wrapText(profile.description, room).slice(0, 2);
  const chips = chipLines(profile, room).slice(0, 2);
  return { chips, description, rows: 2 + description.length + chips.length };
};

/**
 * The rows the picker needs to draw profiles `from` through `to`, the last one's gap left out.
 */
const rowsFrom = (shapes: readonly { rows: number }[], from: number, to: number): number =>
  shapes.slice(from, to + 1).reduce((sum, shape) => sum + shape.rows, 0) - 1;

/**
 * The height the picker would take to show every profile, from its own border to the key line.
 */
export const pickerHeight = (profiles: readonly RunProfile[], panelW: number): number =>
  rowsFrom(
    profiles.map(profile => profileShape(profile, panelW - 8)),
    0,
    profiles.length - 1,
  ) + 4;

/**
 * The profile picker: each profile with its chips, the active one marked.
 */
const drawProfiles = (grid: Grid, model: HomeModel, rect: Rect): void => {
  panel(grid, rect, [{ bold: true, fg: Palette.title, text: 'RUN PROFILES' }], {
    fg: Palette.accent,
  });
  const x = rect.x + 3;
  const w = rect.w - 6;
  const cursor = model.picking ?? 0;
  const shapes = model.profiles.map(profile => profileShape(profile, w - 2));
  const room = rect.h - 4;
  // The window starts as early as it can while still holding the cursor's profile whole.
  let from = 0;
  while (from < cursor && rowsFrom(shapes, from, cursor) > room) {
    from += 1;
  }
  let y = rect.y + 2;
  let index = from;
  for (; index < model.profiles.length; index += 1) {
    const shape = shapes[index];
    if (y + shape.rows - 1 > rect.y + 2 + room) {
      break;
    }
    const profile = model.profiles[index];
    const per = shape.rows;
    const on = index === cursor;
    const active = profile.name === model.profile.name;
    grid.hit(
      rect.x + 1,
      y,
      rect.w - 2,
      per - 1,
      { index, kind: 'profile' },
      `use the ${profile.name} profile`,
    );
    if (on) {
      for (let row = y; row < y + per - 1; row += 1) {
        grid.paint(rect.x + 1, row, rect.w - 2, { bg: Palette.panel });
      }
      grid.put(rect.x + 1, y, '▌', { bg: Palette.panel, fg: Palette.accent });
    }
    grid.segments(
      x,
      y,
      [
        { bold: true, fg: active ? Palette.green : Palette.faint, text: active ? '● ' : '○ ' },
        { bold: true, fg: on ? Palette.white : Palette.text, text: profile.name },
        { fg: Palette.green, text: active ? '  active' : '' },
      ],
      w,
    );
    shape.description.forEach((line, row) =>
      grid.put(x + 2, y + 1 + row, fit(line, w - 2), { fg: on ? Palette.text : Palette.faint }),
    );
    shape.chips.forEach((line, row) =>
      grid.segments(x + 2, y + 1 + shape.description.length + row, line, w - 2),
    );
    y += per;
  }
  // Markers say the list goes on past the panel's edge, in either direction.
  if (from > 0) {
    grid.put(rect.x + rect.w - 12, rect.y + 1, '▲ more above', { fg: Palette.accent });
  }
  if (index < model.profiles.length) {
    grid.put(rect.x + rect.w - 12, rect.y + rect.h - 3, '▼ more below', { fg: Palette.accent });
  }
  grid.segments(
    x,
    rect.y + rect.h - 2,
    [
      { bold: true, fg: Palette.title, text: '⏎' },
      { fg: Palette.muted, text: ' use   ' },
      { bold: true, fg: Palette.title, text: 'n' },
      { fg: Palette.muted, text: ' new profile   ' },
      { bold: true, fg: Palette.title, text: '← or esc' },
      { fg: Palette.muted, text: ' back' },
    ],
    w,
  );
};

/**
 * The editor for a new profile: a name, then each field stepped with ←→.
 */
const drawEditor = (grid: Grid, draft: NonNullable<HomeModel['editing']>, rect: Rect): void => {
  panel(grid, rect, [{ bold: true, fg: Palette.title, text: 'NEW RUN PROFILE' }], {
    fg: Palette.accent,
  });
  const x = rect.x + 3;
  const w = rect.w - 6;
  EditorFields.forEach((field: EditorField, index) => {
    const y = rect.y + 2 + index * 2;
    if (y >= rect.y + rect.h - 3) {
      return;
    }
    const on = index === draft.field;
    if (on) {
      grid.paint(rect.x + 1, y, rect.w - 2, { bg: Palette.panel });
    }
    const value = fieldValue(draft.profile, field);
    const caret = on && field === 'name' ? '▌' : ' ';
    grid.segments(
      x,
      y,
      [
        { bold: on, fg: on ? Palette.title : Palette.muted, text: field.padEnd(10) },
        ...(field === 'name'
          ? [
              {
                bold: true,
                fg: value === '' ? Palette.faint : Palette.white,
                text: value === '' ? 'type a name' : value,
              },
              { fg: Palette.accent, text: caret },
            ]
          : [
              { bold: true, fg: Palette.accent, text: on ? '‹ ' : '  ' },
              {
                bold: true,
                fg:
                  field === 'github' && draft.profile.github === 'real'
                    ? Palette.fail
                    : Palette.white,
                text: value,
              },
              { bold: true, fg: Palette.accent, text: on ? ' ›' : '' },
            ]),
      ],
      w,
    );
  });
  grid.segments(
    x,
    rect.y + rect.h - 2,
    [
      { bold: true, fg: Palette.title, text: '↑↓' },
      { fg: Palette.muted, text: ' field  ' },
      { bold: true, fg: Palette.title, text: '←→' },
      { fg: Palette.muted, text: ' change  ' },
      { bold: true, fg: Palette.title, text: '⏎' },
      { fg: Palette.muted, text: ' save and use  ' },
      { bold: true, fg: Palette.title, text: 'esc' },
      { fg: Palette.muted, text: ' cancel' },
    ],
    w,
  );
};

export const standInBadge = (control: { name: string; standIn: boolean }): Segment[] =>
  control.standIn
    ? [
        {
          bg: Palette.amber,
          bold: true,
          fg: Palette.ink,
          text: ' STAND-IN · no repository is touched ',
        },
      ]
    : [{ bg: Palette.green, bold: true, fg: Palette.ink, text: ` LIVE · ${control.name} ` }];

/**
 * Renders the title line.
 */
const drawBanner = (grid: Grid, cols: number, y: number): number => {
  centered(
    grid,
    y,
    [{ bold: true, fg: Palette.title, text: 'MOTLEY FOOL DEMO · MISSION CONTROL' }],
    0,
    cols,
  );
  return 1;
};

const drawMenu = (grid: Grid, model: HomeModel, rect: Rect): void => {
  panel(grid, rect, [{ bold: true, fg: Palette.title, text: 'WHAT TO DO' }]);
  const x = rect.x + 3;
  const w = rect.w - 6;
  MenuItems.forEach((item, index) => {
    const y = rect.y + 2 + index * 3;
    grid.hit(rect.x + 1, y - 1, rect.w - 2, 3, { index, kind: 'menu' }, item.label.toLowerCase());
    const on = model.choosing === null && index === model.selected;
    if (on) {
      for (let row = y - 1; row <= y + 1; row += 1) {
        grid.paint(rect.x + 1, row, rect.w - 2, { bg: Palette.panel });
      }
      grid.put(rect.x + 1, y, '▌', { bg: Palette.panel, fg: Palette.accent });
    }
    const hint =
      item.id === 'profile'
        ? `${model.profile.name}: ${model.profile.description}`
        : item.id === 'run'
          ? model.profile.agents === 'live'
            ? 'live agents: follows the run log they write'
            : model.scenarios.length > 1
              ? `pick one of ${model.scenarios.length} recorded runs to play`
              : item.hint
          : item.hint;
    grid.segments(
      x,
      y,
      [
        {
          bg: on ? Palette.accent : Palette.muted,
          bold: true,
          fg: Palette.ink,
          text: ` ${item.key} `,
        },
        { bold: true, fg: on ? Palette.white : Palette.text, text: `  ${fit(item.label, 18)}` },
        { fg: on ? Palette.text : Palette.faint, text: hint },
      ],
      w,
    );
  });
};

const drawScenarios = (grid: Grid, model: HomeModel, rect: Rect): void => {
  panel(grid, rect, [{ bold: true, fg: Palette.title, text: 'WHICH RUN' }], { fg: Palette.accent });
  const x = rect.x + 3;
  const w = rect.w - 6;
  model.scenarios.forEach((scenario, index) => {
    const y = rect.y + 2 + index * 3;
    if (y + 1 >= rect.y + rect.h - 2) {
      return;
    }
    const on = index === model.choosing;
    grid.hit(
      rect.x + 1,
      y - 1,
      rect.w - 2,
      3,
      { index, kind: 'scenario' },
      `play ${scenario.name}`,
    );
    if (on) {
      for (let row = y - 1; row <= y + 2; row += 1) {
        grid.paint(rect.x + 1, row, rect.w - 2, { bg: Palette.panel });
      }
      grid.put(rect.x + 1, y, '▌', { bg: Palette.panel, fg: Palette.accent });
    }
    grid.segments(
      x,
      y,
      [
        {
          bg: on ? Palette.accent : Palette.muted,
          bold: true,
          fg: Palette.ink,
          text: ` ${index + 1} `,
        },
        { bold: true, fg: on ? Palette.white : Palette.text, text: `  ${scenario.name}` },
      ],
      w,
    );
    grid.put(x + 5, y + 1, fit(scenario.blurb, w - 5), { fg: on ? Palette.text : Palette.faint });
  });
  grid.segments(
    x,
    rect.y + rect.h - 2,
    [
      { bold: true, fg: Palette.title, text: '⏎' },
      { fg: Palette.muted, text: ' play   ' },
      { bold: true, fg: Palette.title, text: '← or esc' },
      { fg: Palette.muted, text: ' back' },
    ],
    w,
  );
};

const AgentsNote: Record<RunProfile['agents'], string> = {
  live: 'live Claude Code sessions',
  scripted: 'scripted: a recorded run plays back',
};

const dot = (ok: boolean): Segment => ({
  bold: true,
  fg: ok ? Palette.green : Palette.faint,
  text: ok ? '● ' : '○ ',
});

const teammateRows = (profile: RunProfile, status: StatusLine): [string, Segment[]][] => {
  if (!profile.teammate) {
    return [];
  }
  switch (profile.github) {
    case 'real':
      return [
        [
          'Teammate',
          [
            dot(status.peer.collaborator && status.peer.tokenPresent),
            { bold: true, fg: Palette.teammate, text: status.peer.login },
            {
              fg: Palette.muted,
              text:
                ' · a second account run by a script · ' +
                `${status.peer.collaborator ? 'collaborator' : 'not a collaborator'} · ` +
                `${status.peer.tokenPresent ? 'token present' : 'token missing'}`,
            },
          ],
        ],
      ];
    case 'simulated':
      return [
        [
          'Teammate',
          [
            dot(true),
            { bold: true, fg: Palette.teammate, text: status.peer.login },
            { fg: Palette.muted, text: ' · scripted, on the stand-in GitHub' },
          ],
        ],
      ];
  }
};

const drawStatus = (grid: Grid, model: HomeModel, rect: Rect): void => {
  panel(grid, rect, [{ bold: true, fg: Palette.title, text: 'THE DEMO REPOSITORY' }]);
  const x = rect.x + 3;
  const w = rect.w - 6;
  grid.segments(x, rect.y + 2, standInBadge(model.control), w);
  const status = model.status;
  if (status === null && !model.checking && (model.statusError ?? '') !== '') {
    grid.segments(
      x,
      rect.y + 4,
      [{ bold: true, fg: Palette.fail, text: '✗ Could not read it' }],
      w,
    );
    wrapText(model.statusError ?? '', w)
      .slice(0, Math.max(1, rect.h - 7))
      .forEach((line, row) => grid.put(x, rect.y + 5 + row, fit(line, w), { fg: Palette.text }));
    return;
  }
  if (status === null) {
    const frame = SpinnerFrames[Math.floor(model.time * 12) % SpinnerFrames.length];
    grid.segments(
      x,
      rect.y + 4,
      model.checking
        ? [
            { bold: true, fg: Palette.accent, text: `${frame} ` },
            { fg: Palette.text, text: 'Checking what is there' },
          ]
        : [{ fg: Palette.muted, text: 'Its state is not known yet' }],
      w,
    );
    return;
  }
  const rows: [string, Segment[]][] = [
    [
      'Seeded',
      [
        dot(status.seeded),
        {
          bold: true,
          fg: status.seeded ? Palette.green : Palette.amber,
          text: status.seeded ? 'yes, ready to run' : 'not yet',
        },
      ],
    ],
    [
      'Issues',
      [
        { bold: true, fg: Palette.text, text: `${status.issues.open} open` },
        { fg: Palette.muted, text: ` · ${status.issues.closed} closed` },
      ],
    ],
    [
      'Pull requests',
      [
        { bold: true, fg: Palette.text, text: `${status.pullRequests.open} open` },
        {
          fg: Palette.muted,
          text: ` · ${status.pullRequests.merged} merged · ${status.pullRequests.closed} closed`,
        },
      ],
    ],
    ['Branches', [{ bold: true, fg: Palette.text, text: String(status.branches) }]],
    [
      'Main',
      [
        {
          fg: Palette.text,
          text:
            status.mainAheadOfBase === 0
              ? 'at its starting commit'
              : `${plural(status.mainAheadOfBase, 'commit')} ahead of its start`,
        },
      ],
    ],
    /* Each row below states only what the active profile actually uses, so the screen never claims
       a real part it simulates. */
    ...teammateRows(model.profile, status),
    [
      'CI',
      model.profile.ci === 'simulated'
        ? [
            dot(true),
            {
              fg: Palette.text,
              text:
                model.profile.github === 'real'
                  ? 'simulated on this machine, reported to GitHub'
                  : 'simulated on this machine',
            },
          ]
        : [
            dot(status.ci.workflowRegistered),
            {
              fg: Palette.text,
              text: status.ci.workflowRegistered
                ? 'GitHub Actions workflow registered'
                : 'no workflow',
            },
            {
              fg: Palette.muted,
              text:
                status.ci.lastConclusion === null
                  ? ' · no run yet'
                  : ` · last run: ${status.ci.lastConclusion}`,
            },
          ],
    ],
    [
      'Agents',
      [
        dot(true),
        {
          fg: Palette.text,
          text: AgentsNote[model.profile.agents],
        },
      ],
    ],
  ];
  rows.forEach(([label, parts], index) => {
    const y = rect.y + 4 + index;
    if (y >= rect.y + rect.h - 1) {
      return;
    }
    grid.put(x, y, fit(label, 16), { fg: Palette.muted });
    grid.segments(x + 16, y, parts, w - 16);
  });
  if (model.checking) {
    const frame = SpinnerFrames[Math.floor(model.time * 12) % SpinnerFrames.length];
    grid.put(rect.x + rect.w - 14, rect.y, ` ${frame} checking `, { fg: Palette.accent });
  }
};

/**
 * Draws the control room's first screen: the title, what can be done, and the state of the demo
 * repository.
 */
export const renderHome = (model: HomeModel): Grid => {
  const { cols, rows } = model;
  if (cols < MinColumns || rows < MinRows) {
    return drawTooSmall(cols, rows, MinColumns, MinRows);
  }
  const grid = new Grid(cols, rows);
  const bannerRows = 1;
  const panelW = Math.min(72, Math.floor((cols - 6) / 2));
  /* Three rows an item, so the menu grows with it and its last item never meets the border. The
     picker grows further, as far as the screen allows, so every profile shows at once where it
     can. */
  const menuH = Math.max(15, MenuItems.length * 3 + 3);
  const panelH =
    model.picking === null
      ? menuH
      : Math.max(menuH, Math.min(pickerHeight(model.profiles, panelW), rows - bannerRows - 7));
  const top = Math.max(1, Math.floor((rows - 1 - (bannerRows + 4 + panelH)) / 2));
  drawBanner(grid, cols, top);
  centered(grid, top + bannerRows + 1, [
    { fg: Palette.text, text: 'the control room for the demo' },
    { fg: Palette.muted, text: '   ·   one sentence in, a fleet of agents out' },
  ]);

  const left = Math.floor((cols - (panelW * 2 + 2)) / 2);
  const y = top + bannerRows + 4;
  const menuRect: Rect = { h: panelH, w: panelW, x: left, y };
  if (model.editing !== null) {
    drawEditor(grid, model.editing, menuRect);
  } else if (model.picking !== null) {
    drawProfiles(grid, model, menuRect);
  } else if (model.choosing === null) {
    drawMenu(grid, model, menuRect);
  } else {
    drawScenarios(grid, model, menuRect);
  }
  const profile = profileSegments(model.profile);
  grid.segments(cols - segmentsWidth(profile) - 1, 0, profile, segmentsWidth(profile));
  drawStatus(grid, model, { h: panelH, w: panelW, x: left + panelW + 2, y });

  if (model.notice !== '') {
    centered(grid, y + panelH + 1, [{ fg: Palette.text, text: model.notice }]);
  }
  const pairs = (list: [string, string][]): Segment[] =>
    list.flatMap(([name, does], index): Segment[] => [
      { bold: true, fg: Palette.title, text: `${index === 0 ? ' ' : ''}${name}` },
      { fg: Palette.muted, text: ` ${does}  ` },
    ]);
  // The footer names the keys of whatever is open, not Home's.
  const keys: Segment[] =
    model.editing === null
      ? model.picking === null
        ? model.choosing === null
          ? pairs([
              ['↑↓', 'move'],
              ['⏎', 'choose'],
              // Early in the line, so the badge at the footer's right never covers it.
              ...(model.mouse === undefined || model.mouse === null
                ? []
                : [['m', model.mouse ? 'mouse: on' : 'mouse: off'] as [string, string]]),
              ...MenuItems.map((item): [string, string] => [
                item.key.toLowerCase(),
                item.label.toLowerCase(),
              ]),
            ])
          : pairs([
              ['↑↓', 'move'],
              ['⏎', 'play'],
              ['← or esc', 'back'],
            ])
        : pairs([
            ['↑↓', 'move'],
            ['⏎', 'use'],
            ['n', 'new profile'],
            ['← or esc', 'back'],
          ])
      : pairs([
          ['↑↓', 'field'],
          ['←→', 'change'],
          ['type', 'the name'],
          ['⏎', 'save and use'],
          ['esc', 'cancel'],
        ]);
  grid.segments(0, rows - 1, keys, cols);
  const badge = standInBadge(model.control);
  grid.segments(cols - segmentsWidth(badge) - 1, rows - 1, badge, segmentsWidth(badge));
  return grid;
};
