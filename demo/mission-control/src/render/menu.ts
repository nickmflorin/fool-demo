import type { Grid, Segment } from './grid.ts';
import type { StatusLine } from '../control/contract.ts';
import type { MenuItem, MenuQuestion } from '../menu.ts';
import type { RunProfile } from '../profiles.ts';

import { plural } from '../words.ts';

import { panel, segmentsWidth } from './chrome.ts';
import { fit, width } from './grid.ts';
import { Palette } from './theme.ts';

/**
 * Defines what the menu shows: its lines, where the cursor is, and the state of the demo's
 * repository where the screen asked for it.
 */
export interface MenuFrame {
  github: RunProfile['github'];
  index: number;
  /**
   * Whether Seed and Reset go to the built-in stand-in, which touches no repository.
   */
  isStandIn: boolean;
  items: readonly MenuItem[];
  /**
   * What just happened, or why the last key did nothing.
   */
  note: string;
  /**
   * What the menu asks before a line acts, shown in place of its lines.
   */
  question: MenuQuestion | null;
  /**
   * The repository's state: null leaves it out, and the words stand in for one not read.
   */
  repository: null | StatusLine | string;
}

/**
 * Returns what keeps the Teammate from working, where GitHub is real and needs an account for them.
 */
const teammateWords = (
  github: RunProfile['github'],
  { collaborator, tokenPresent }: StatusLine['peer'],
): ' · the Teammate has no token' | ' · the Teammate is not a collaborator' | '' => {
  switch (github) {
    case 'real':
      return tokenPresent
        ? collaborator
          ? ''
          : ' · the Teammate is not a collaborator'
        : ' · the Teammate has no token';
    case 'simulated':
      return '';
  }
};

/**
 * Returns what the demo's repository holds.
 */
const repositoryWords = (status: StatusLine, github: RunProfile['github']): Segment[] => [
  {
    bold: true,
    fg: status.seeded ? Palette.green : Palette.amber,
    text: status.seeded ? 'seeded' : 'not seeded',
  },
  {
    fg: Palette.text,
    text:
      ` · ${plural(status.issues.open, 'open issue')}` +
      ` · ${plural(status.pullRequests.open, 'open pull request')}`,
  },
  { fg: Palette.amber, text: teammateWords(github, status.peer) },
];

/**
 * Draws the question a line of the menu asks before it acts.
 */
const drawQuestion = (grid: Grid, { asks, means, title, yes }: MenuQuestion): void => {
  const lines: Segment[][] = [
    [{ bold: true, fg: Palette.white, text: asks }],
    [{ fg: Palette.text, text: means }],
    [],
    [
      { fg: Palette.text, text: 'Press ' },
      { bg: Palette.amber, bold: true, fg: Palette.ink, text: ' Y ' },
      { bold: true, fg: Palette.white, text: ` to ${yes}` },
      { fg: Palette.muted, text: '   ·   any other key goes back, and nothing changes' },
    ],
  ];
  const w = Math.min(grid.cols - 4, Math.max(84, ...lines.map(line => segmentsWidth(line) + 8)));
  const h = lines.length + 4;
  const x = Math.floor((grid.cols - w) / 2);
  const y = Math.max(1, Math.floor((grid.rows - h) / 2));
  grid.clear({ h, w, x, y }, Palette.background);
  grid.targets.length = 0;
  panel(grid, { h, w, x, y }, [{ bold: true, fg: Palette.amber, text: title }]);
  lines.forEach((line, index) => grid.segments(x + 4, y + 2 + index, line, w - 8));
};

/**
 * Draws the menu over the screen behind it.
 */
export const drawMenu = (
  grid: Grid,
  { github, index, isStandIn, items, note, question, repository }: MenuFrame,
): void => {
  if (question !== null) {
    drawQuestion(grid, question);
    return;
  }
  const labelW = Math.max(...items.map(({ label }) => width(label))) + 3;
  const w = Math.min(
    grid.cols - 4,
    Math.max(84, labelW + 12 + Math.max(...items.map(({ does }) => width(does)))),
  );
  const top = note === '' ? 0 : 2;
  const h = items.length + top + (repository === null ? 4 : 6);
  const x = Math.floor((grid.cols - w) / 2);
  const y = Math.max(1, Math.floor((grid.rows - h) / 2));
  grid.clear({ h, w, x, y }, Palette.background);
  // A click beside a line lands on the menu, never on the screen behind it.
  grid.targets.length = 0;
  panel(grid, { h, w, x, y }, [{ bold: true, fg: Palette.amber, text: 'MENU' }]);
  if (note !== '') {
    grid.put(x + 3, y + 2, fit(note, w - 6), { fg: Palette.amber });
  }
  items.forEach(({ does, key, label }, line) => {
    const row = y + 2 + top + line;
    const isOn = line === index;
    if (isOn) {
      grid.paint(x + 1, row, w - 2, { bg: Palette.panel });
      grid.put(x + 2, row, '▸', { fg: Palette.amber });
    }
    grid.put(x + 4, row, key, { bold: true, fg: Palette.amber });
    grid.put(x + 7, row, label, { bold: isOn, fg: isOn ? Palette.white : Palette.text });
    grid.put(x + 7 + labelW, row, fit(does, w - labelW - 10), { fg: Palette.muted });
    grid.hit(x + 1, row, w - 2, 1, { index: line, kind: 'menu' }, label);
  });
  if (repository !== null) {
    grid.segments(
      x + 4,
      y + h - 3,
      [
        {
          fg: Palette.muted,
          text: isStandIn ? 'Repository (stand-in, none is touched)  ' : 'Repository  ',
        },
        ...(typeof repository === 'string'
          ? [{ fg: Palette.text, text: repository }]
          : repositoryWords(repository, github)),
      ],
      w - 8,
    );
  }
  const keys = ' ↑↓ ⏎ or a letter · esc closes ';
  grid.put(x + w - width(keys) - 2, y + h - 1, keys, { fg: Palette.muted });
};
