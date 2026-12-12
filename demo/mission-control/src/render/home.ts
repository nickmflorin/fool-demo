import type { Rect } from './effects.ts';
import type { Segment } from './grid.ts';
import type { StatusLine } from '../control/contract.ts';
import type { EditorField, RunProfile } from '../profiles.ts';

import { EditorFields, fieldValue, profileChips } from '../profiles.ts';
import type { Scenario } from '../scenarios.ts';
import { recordedScenario } from '../scenarios.ts';

import { centered, drawTooSmall, panel, profileSegments, segmentsWidth } from './chrome.ts';
import { MinColumns, MinRows } from './context.ts';
import { bannerLines, bigWidth, drawSolidLines } from './effects.ts';
import { fit, Grid } from './grid.ts';
import { mix, Palette, pulse, SpinnerFrames } from './theme.ts';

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
  notice: string;
  /**
   * Why the last status read failed; empty when it did not.
   */
  statusError?: string;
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
        : { lines: [...lines.slice(0, -1), [...(lines.at(-1) ?? []), ...parts]], used: used + size };
    },
    { lines: [], used: 0 },
  ).lines;

/**
 * The profile picker: each profile with its chips, the active one marked.
 */
const drawProfiles = (grid: Grid, model: HomeModel, rect: Rect): void => {
  panel(grid, rect, [{ bold: true, fg: Palette.title, text: 'RUN PROFILES' }], {
    fg: Palette.accent,
  });
  const x = rect.x + 3;
  const w = rect.w - 6;
  // A name, two lines of description, two lines of chips and a gap.
  const per = 6;
  const room = Math.max(1, Math.floor((rect.h - 4) / per));
  const cursor = model.picking ?? 0;
  const from = Math.max(0, Math.min(cursor - room + 1, model.profiles.length - room));
  model.profiles.slice(from, from + room).forEach((profile, offset) => {
    const index = from + offset;
    const y = rect.y + 2 + offset * per;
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
      for (let row = y; row <= y + 4; row += 1) {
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
    wrapText(profile.description, w - 2)
      .slice(0, 2)
      .forEach((line, row) =>
        grid.put(x + 2, y + 1 + row, fit(line, w - 2), { fg: on ? Palette.text : Palette.faint }),
      );
    chipLines(profile, w - 2)
      .slice(0, 2)
      .forEach((line, row) => grid.segments(x + 2, y + 3 + row, line, w - 2));
  });
  grid.segments(
    x,
    rect.y + rect.h - 2,
    [
      { bold: true, fg: Palette.title, text: '⏎' },
      { fg: Palette.muted, text: ' use   ' },
      { bold: true, fg: Palette.title, text: 'n' },
      { fg: Palette.muted, text: ' new profile   ' },
      { bold: true, fg: Palette.title, text: 'esc' },
      { fg: Palette.muted, text: ' back' },
    ],
    w,
  );
};

/**
 * The editor for a new profile: a name, then each field stepped with ←→.
 */
const drawEditor = (grid: Grid, model: HomeModel, rect: Rect): void => {
  const draft = model.editing!;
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
    const caret = on && field === 'name' && pulse(model.time, 1.1) > 0.5 ? '▌' : ' ';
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

const drawBanner = (grid: Grid, cols: number, y: number, time: number): number => {
  const banner = bannerLines(cols);
  drawSolidLines(grid, banner, Math.floor((cols - bigWidth(banner)) / 2), y);
  return banner.length;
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
            : recordedScenario(model.profile.recording, model.scenarios) !== undefined
              ? `plays ${recordedScenario(model.profile.recording, model.scenarios)!.name}`
              : model.scenarios.length > 1
                ? `choose one of ${model.scenarios.length} scripted runs`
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
      { bold: true, fg: Palette.title, text: 'esc' },
      { fg: Palette.muted, text: ' back' },
    ],
    w,
  );
};

const drawStatus = (grid: Grid, model: HomeModel, rect: Rect): void => {
  panel(grid, rect, [{ bold: true, fg: Palette.title, text: 'THE DEMO REPOSITORY' }]);
  const x = rect.x + 3;
  const w = rect.w - 6;
  grid.segments(x, rect.y + 2, standInBadge(model.control), w);
  const status = model.status;
  if (status === null && !model.checking && (model.statusError ?? '') !== '') {
    grid.segments(x, rect.y + 4, [{ bold: true, fg: Palette.fail, text: '✗ Could not read it' }], w);
    wrapText(model.statusError ?? '', w)
      .slice(0, Math.max(1, rect.h - 7))
      .forEach((line, row) => grid.put(x, rect.y + 5 + row, fit(line, w), { fg: Palette.text }));
    return;
  }
  if (status === null) {
    const frame = SpinnerFrames[Math.floor(model.time * 12) % SpinnerFrames.length]!;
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
  const dot = (ok: boolean): Segment => ({
    bold: true,
    fg: ok ? Palette.green : Palette.faint,
    text: ok ? '● ' : '○ ',
  });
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
              : `${status.mainAheadOfBase} commits ahead of its start`,
        },
      ],
    ],
    [
      'Teammate',
      [
        dot(status.peer.collaborator && status.peer.tokenPresent),
        { bold: true, fg: Palette.teammate, text: status.peer.login },
        {
          fg: Palette.muted,
          text: ` · ${status.peer.collaborator ? 'collaborator' : 'not a collaborator'} · ${status.peer.tokenPresent ? 'token present' : 'token missing'}`,
        },
      ],
    ],
    [
      'CI',
      [
        dot(status.ci.workflowRegistered),
        {
          fg: Palette.text,
          text: status.ci.workflowRegistered ? 'workflow registered' : 'no workflow',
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
    const frame = SpinnerFrames[Math.floor(model.time * 12) % SpinnerFrames.length]!;
    grid.put(rect.x + rect.w - 14, rect.y, ` ${frame} checking `, { fg: Palette.accent });
  }
};

/**
 * The control room's first screen: the title, what can be done, and the state of the demo repository.
 */
export const renderHome = (model: HomeModel): Grid => {
  const { cols, rows } = model;
  if (cols < MinColumns || rows < MinRows) {
    return drawTooSmall(cols, rows, MinColumns, MinRows);
  }
  const grid = new Grid(cols, rows);
  // Three rows an item, so the menu grows with it and its last item never meets the border.
  const panelH = Math.max(15, MenuItems.length * 3 + 3);
  const bannerRows = bannerLines(cols).length;
  const top = Math.max(1, Math.floor((rows - 1 - (bannerRows + 4 + panelH)) / 2));
  drawBanner(grid, cols, top, model.time);
  centered(grid, top + bannerRows + 1, [
    { fg: Palette.text, text: 'the control room for the demo' },
    { fg: Palette.muted, text: '   ·   one sentence in, a fleet of agents out' },
  ]);

  const panelW = Math.min(72, Math.floor((cols - 6) / 2));
  const left = Math.floor((cols - (panelW * 2 + 2)) / 2);
  const y = top + bannerRows + 4;
  const menuRect: Rect = { h: panelH, w: panelW, x: left, y };
  if (model.editing !== null) {
    drawEditor(grid, model, menuRect);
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
    centered(grid, y + panelH + 1, [
      { fg: mix(Palette.muted, Palette.green, pulse(model.time, 0.8)), text: model.notice },
    ]);
  }
  const pairs = (list: [string, string][]): Segment[] =>
    list.flatMap(([name, does], index): Segment[] => [
      { bold: true, fg: Palette.title, text: `${index === 0 ? ' ' : ''}${name}` },
      { fg: Palette.muted, text: ` ${does}  ` },
    ]);
  // The footer names the keys of whatever is open, not Home's.
  const keys: Segment[] =
    model.editing !== null
      ? pairs([
          ['↑↓', 'field'],
          ['←→', 'change'],
          ['type', 'the name'],
          ['⏎', 'save and use'],
          ['esc', 'cancel'],
        ])
      : model.picking !== null
        ? pairs([
            ['↑↓', 'move'],
            ['⏎', 'use'],
            ['n', 'new profile'],
            ['esc', 'back'],
          ])
        : model.choosing !== null
          ? pairs([
              ['↑↓', 'move'],
              ['⏎', 'play'],
              ['esc', 'back'],
            ])
          : pairs([
              ['↑↓', 'move'],
              ['⏎', 'choose'],
              ...MenuItems.map((item): [string, string] => [item.key.toLowerCase(), item.label.toLowerCase()]),
            ]);
  grid.segments(0, rows - 1, keys, cols);
  const badge = standInBadge(model.control);
  grid.segments(cols - segmentsWidth(badge) - 1, rows - 1, badge, segmentsWidth(badge));
  return grid;
};
