import { describe, expect, it } from 'vitest';

import type { Item, PlacedBox } from '../../mission-control/src/agents-view/layout.ts';
import type { TreeNode, WorkTree } from '../../mission-control/src/tree.ts';

import { fillChart } from '../../mission-control/src/agents-view/fill.ts';
import { isQuiet, itemOf, stagesUnder } from '../../mission-control/src/agents-view/items.ts';
import { FoldedId, layoutChart } from '../../mission-control/src/agents-view/layout.ts';
import { crossingsIn, numberOf } from '../../mission-control/src/agents-view/links.ts';
import {
  cellsOn,
  isAlongside,
  labelSpot,
  routeBetween,
} from '../../mission-control/src/agents-view/route.ts';
import { boxToward } from '../../mission-control/src/agents-view/select.ts';
import { initialState, reduce } from '../../mission-control/src/state.ts';
import { initialTree } from '../../mission-control/src/tree.ts';
import { plainResult } from '../../mission-control/src/words.ts';

const Half = { h: 26, w: 169, x: 44, y: 1 };

const item = (id: string, over: Partial<Item> = {}): Item => ({
  id,
  isClosed: false,
  isDone: false,
  keepsForks: false,
  least: 24,
  lines: 2,
  stages: [],
  touched: 0,
  ...over,
});

const reviewOf = (id: string): Item =>
  item(`${id}/reviewer`, {
    keepsForks: true,
    lines: 4,
    stages: [['a', 'b', 'c', 'd', 'e', 'f'].map(name => item(`${id}/${name}`, { lines: 3 }))],
  });

const boxOf = (boxes: readonly PlacedBox[], id: string): PlacedBox => {
  const found = boxes.find(box => box.id === id);
  if (found === undefined) {
    throw new Error(`no box for ${id}`);
  }
  return found;
};

const overlap = (a: PlacedBox, b: PlacedBox): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const expectSound = (boxes: readonly PlacedBox[]): void => {
  for (const [index, box] of boxes.entries()) {
    expect(box.x).toBeGreaterThanOrEqual(Half.x);
    expect(box.y).toBeGreaterThanOrEqual(Half.y);
    expect(box.x + box.w).toBeLessThanOrEqual(Half.x + Half.w);
    expect(box.y + box.h).toBeLessThanOrEqual(Half.y + Half.h);
    expect(boxes.slice(index + 1).filter(other => overlap(box, other))).toStrictEqual([]);
  }
};

describe('layoutChart', () => {
  it('puts agents forked together beside each other, under what forked them', () => {
    const root = item('root', {
      stages: [[item('issue', { stages: [[item('writer'), item('tester')]] })]],
    });
    const { boxes } = layoutChart(root, Half);
    expectSound(boxes);
    const writer = boxOf(boxes, 'writer');
    const tester = boxOf(boxes, 'tester');
    expect(writer.y).toBe(tester.y);
    expect(writer.y).toBeGreaterThan(boxOf(boxes, 'issue').y);
    expect(writer.x).toBeLessThan(tester.x);
  });

  it('puts what followed a fan-out under it', () => {
    const root = item('root', {
      stages: [
        [
          item('review', {
            keepsForks: true,
            stages: [
              [item('lens', { isClosed: true }), item('rules', { isClosed: true })],
              [item('refuter')],
            ],
          }),
        ],
      ],
    });
    const { boxes } = layoutChart(root, Half);
    expectSound(boxes);
    expect(boxOf(boxes, 'refuter').y).toBeGreaterThan(boxOf(boxes, 'lens').y);
  });

  it('keeps every reader of a review on screen while another issue is built beside it', () => {
    const root = item('root', {
      stages: [
        [
          item('skill', {
            stages: [
              [
                item('#1', {
                  stages: [
                    [
                      item('implementer', { isClosed: true, lines: 1 }),
                      item('self-review', { stages: [[reviewOf('#1')]] }),
                    ],
                  ],
                }),
                item('#2', { stages: [[item('#2/writer')]] }),
              ],
            ],
          }),
        ],
      ],
    });
    const { boxes } = layoutChart(root, Half);
    expectSound(boxes);
    expect(boxes.filter(({ id }) => /^#1\/[a-f]$/.test(id))).toHaveLength(6);
    expect(boxes.map(({ id }) => id)).toContain('#2/writer');
  });

  it('keeps every reader of a live review, whose rule readers work beside the lead', () => {
    const readers = (kind: string, count: number): Item[] =>
      Array.from({ length: count }, (_reader, index) => item(`${kind}-${index}`, { lines: 4 }));

    const lead = item('lead', { keepsForks: true, lines: 4, stages: [readers('lens', 5)] });
    const root = item('root', {
      stages: [
        [item('planning', { isClosed: true, isDone: true })],
        [
          item('self-review', { stages: [[lead, ...readers('rules', 3)]] }),
          item('code-review', { stages: [[item('reader')]] }),
        ],
      ],
    });
    const { boxes } = layoutChart(root, { ...Half, w: 150 });
    expectSound(boxes);
    expect(boxes.filter(({ id }) => /^(?:lens|rules)-/.test(id))).toHaveLength(8);
  });

  it('keeps a row in the order its forks started, whichever of them forked', () => {
    const review = item('review', {
      stages: [
        [
          item('lead'),
          item('rules-0'),
          item('rules-1'),
          item('rules-2'),
          item('built-in', { stages: [[item('x')]] }),
        ],
      ],
    });
    const { boxes } = layoutChart(item('root', { stages: [[review]] }), { ...Half, w: 130 });
    expect(boxOf(boxes, 'lead').x).toBeLessThan(boxOf(boxes, 'built-in').x);
  });

  it('starts each connector at the box it leaves, where columns are of unequal height', () => {
    const closed = ['a', 'b', 'c', 'd', 'e'].map(id => item(id, { isClosed: true }));
    const review = item('review', { keepsForks: true, stages: [closed, [item('refuter')]] });
    const { boxes, wires } = layoutChart(item('root', { stages: [[review]] }), { ...Half, w: 90 });
    const starts = wires.filter(({ to }) => to === 'refuter').map(({ points }) => points.at(0));
    expect(starts.length).toBeGreaterThan(1);
    expect(
      starts.filter(
        start =>
          !boxes.some(
            ({ h, w, x, y }) => start?.y === y + h - 1 && start.x >= x && start.x < x + w,
          ),
      ),
    ).toStrictEqual([]);
  });

  it('ends a connector at every box but the first', () => {
    const { boxes, wires } = layoutChart(
      item('root', { stages: [[item('skill', { stages: [[reviewOf('#1')]] })]] }),
      Half,
    );
    expect(new Set(wires.map(({ to }) => to))).toStrictEqual(
      new Set(boxes.map(({ id }) => id).filter(id => id !== 'root')),
    );
  });

  it('keeps finished branches, and folds the oldest into one box where they overflow', () => {
    const closed = (count: number): Item =>
      item('root', {
        stages: [
          Array.from({ length: count }, (_branch, index) =>
            item(`done-${index}`, { isClosed: true, lines: 1, touched: index }),
          ),
        ],
      });

    const few = layoutChart(closed(5), Half);
    expectSound(few.boxes);
    expect(few.folded).toStrictEqual([]);

    const many = layoutChart(closed(60), Half);
    expectSound(many.boxes);
    expect(many.boxes.map(({ id }) => id)).toContain(FoldedId);
    expect(many.boxes.map(({ id }) => id)).toContain('done-59');
    expect(many.folded.at(0)).toBe('done-0');
    expect(many.boxes.length - 2 + many.folded.length).toBe(60);
  });

  it('shrinks only the branch at work that has to give way', () => {
    const small = { ...Half, h: 12, w: 70 };
    const { boxes } = layoutChart(
      item('root', {
        stages: [
          [
            item('old', { stages: [[reviewOf('old')]], touched: 1 }),
            item('new', { stages: [[item('new/fixer')]], touched: 2 }),
          ],
        ],
      }),
      small,
    );
    expect(boxes.map(({ id }) => id)).toContain('new/fixer');
    expect(boxes.map(({ id }) => id)).not.toContain('old/a');
  });
});

describe('layoutChart, from one picture to the next', () => {
  const place = (boxes: readonly PlacedBox[], id: string): number[] => {
    const { x, y } = boxOf(boxes, id);
    return [x, y];
  };

  it('moves nothing when one of two agents at work is done', () => {
    const at = (tester: Partial<Item>): Item =>
      item('root', {
        stages: [[item('issue', { stages: [[item('writer'), item('tester', tester)]] })]],
      });

    const before = layoutChart(at({}), Half);
    const after = layoutChart(at({ isDone: true }), Half, before.boxes);
    expect(after.boxes).toStrictEqual(before.boxes);
  });

  it('keeps a branch where it was when the one before it is over', () => {
    const branch = (id: string, isClosed = false): Item =>
      item(id, isClosed ? { isClosed, lines: 1 } : { stages: [[item(`${id}/writer`)]] });

    const before = layoutChart(item('root', { stages: [[branch('one'), branch('two')]] }), Half);
    const after = layoutChart(
      item('root', { stages: [[branch('one', true), branch('two')]] }),
      Half,
      before.boxes,
    );
    expect(place(after.boxes, 'two')).toStrictEqual(place(before.boxes, 'two'));
    expect(place(after.boxes, 'two/writer')).toStrictEqual(place(before.boxes, 'two/writer'));
  });
});

describe('layoutChart, where the work does not all fit', () => {
  it('shrinks the branch with the least at work, never a fan-out', () => {
    const { boxes } = layoutChart(
      item('root', {
        stages: [
          [
            item('review', {
              stages: [Array.from({ length: 6 }, (_fork, index) => item(`reader-${index}`))],
              touched: 1,
            }),
            item('fix', { stages: [[item('fixer', { least: 60 })]], touched: 9 }),
          ],
        ],
      }),
      { h: 22, w: 110, x: 0, y: 0 },
    );
    const ids = boxes.map(({ id }) => id);
    expect(ids).toContain('reader-5');
    expect(ids).not.toContain('fixer');
  });
});

describe('fillChart', () => {
  const chart = {
    boxes: [
      { h: 4, id: 'writer', w: 30, x: 44, y: 1 },
      { h: 4, id: 'under', w: 30, x: 44, y: 12 },
    ],
    folded: [],
    wires: [],
  };

  const chips = (...ids: string[]): { also: string[]; id: string; w: number }[] =>
    ids.map(id => ({ also: [], id, w: 20 }));

  it('grows a box to what it has to say, and never into another', () => {
    const { boxes } = fillChart(chart, Half, id => (id === 'writer' ? 30 : null), []);
    expectSound(boxes);
    expect(boxOf(boxes, 'writer')).toMatchObject({ h: 10, w: 64, x: 44, y: 1 });
    expect(boxOf(boxes, 'under')).toStrictEqual(chart.boxes[1]);
  });

  it('strings finished work out in order beside what started it', () => {
    const { boxes, wires } = fillChart(chart, Half, () => null, [
      { from: 'writer', options: [chips('first', 'second')] },
    ]);
    expectSound(boxes);
    expect(boxOf(boxes, 'first').y).toBe(1);
    expect(boxOf(boxes, 'second').x).toBeGreaterThan(boxOf(boxes, 'first').x);
    expect(wires.map(({ to }) => to)).toStrictEqual(['first', 'second']);
  });

  it('counts the oldest in one box where they do not all fit', () => {
    const ids = Array.from({ length: 12 }, (_chip, index) => `chip-${index}`);
    const { boxes } = fillChart(chart, Half, () => null, [
      { from: 'writer', options: [chips(...ids)] },
    ]);
    expectSound(boxes);
    const counted = boxOf(boxes, 'chip-0');
    expect(counted.also?.length).toBeGreaterThan(0);
    expect(boxes.map(({ id }) => id)).toContain('chip-11');
    expect(boxes.length - 2 + (counted.also?.length ?? 0)).toBe(12);
  });

  it('adds nothing where there is no room', () => {
    expect(
      fillChart({ ...chart, boxes: [{ ...Half, id: 'writer' }] }, Half, () => 90, [
        { from: 'writer', options: [chips('first')] },
      ]).boxes,
    ).toHaveLength(1);
  });
});

const node = (id: string, over: Partial<TreeNode> = {}): TreeNode => ({
  children: [],
  depth: 0,
  detail: null,
  developer: 'nick',
  ended: null,
  endedLog: null,
  hollow: false,
  id,
  kind: 'agent',
  label: null,
  model: null,
  name: id,
  parent: 'root',
  ruleIds: {},
  started: 0,
  startedLog: 0,
  state: 'running',
  step: null,
  summary: null,
  topics: {},
  touched: 0,
  ...over,
});

const treeOf = (...nodes: readonly TreeNode[]): WorkTree => ({
  ...initialTree(),
  native: true,
  nodes: Object.fromEntries(nodes.map(entry => [entry.id, entry])),
});

describe('stagesUnder', () => {
  it('groups what ran at once, and starts a new stage for what came after', () => {
    const session = node('root', {
      children: ['writer', 'tester', 'prose'],
      kind: 'session',
      parent: null,
    });
    const tree = treeOf(
      session,
      node('writer', { ended: 10, started: 1 }),
      node('tester', { ended: 12, started: 2 }),
      node('prose', { started: 13 }),
    );
    expect(stagesUnder(tree, session, 20).map(stage => stage.map(({ id }) => id))).toStrictEqual([
      ['writer', 'tester'],
      ['prose'],
    ]);
  });

  it('draws nothing that has not started yet', () => {
    const session = node('root', { children: ['later'], kind: 'session', parent: null });
    expect(stagesUnder(treeOf(session, node('later', { started: 9 })), session, 5)).toStrictEqual(
      [],
    );
  });

  it('puts refuters under the readers, even where they overlap', () => {
    const reviewer = node('root', { children: ['lens', 'refuter'], parent: null });
    const tree = treeOf(
      reviewer,
      node('lens', { started: 1 }),
      node('refuter', { name: 'pr-finding-refuter', started: 2 }),
    );
    expect(stagesUnder(tree, reviewer, 5)).toHaveLength(2);
  });
});

describe('itemOf', () => {
  it('keeps a finished skill open while a session it started still works', () => {
    const skill = node('skill', {
      children: ['issue'],
      ended: 5,
      kind: 'skill',
      state: 'done',
    });
    const tree = treeOf(
      node('root', { children: ['skill'], kind: 'session', parent: null }),
      skill,
      node('issue', { children: ['writer'], kind: 'session', parent: 'skill' }),
      node('writer', { parent: 'issue' }),
    );
    const measured = itemOf(tree, skill, 60, () => ({ keepsForks: false, least: 20, lines: 2 }));
    expect(measured.isClosed).toBe(false);
    expect(measured.stages.flat().map(({ id }) => id)).toStrictEqual(['issue']);
  });
});

describe('isQuiet, for a skill its session left open', () => {
  const treeWith = (next: Partial<TreeNode>): WorkTree =>
    treeOf(
      node('root', { children: ['sweep', 'review'], kind: 'session', parent: null }),
      node('sweep', { children: ['prose'], kind: 'skill', started: 1 }),
      node('prose', { ended: 10, parent: 'sweep', started: 2, state: 'done', touched: 10 }),
      node('review', { kind: 'skill', ...next }),
    );

  it.each([
    ['went on to something else', 12, true],
    ['only ran something beside it', 5, false],
  ])('answers whether the session %s', (_case, started, expected) => {
    const tree = treeWith({ started });
    expect(isQuiet(tree, tree.nodes['sweep'] ?? node('none'), 20)).toBe(expected);
  });
});

describe('itemOf, for a row with one fork over', () => {
  it('keeps the place of what is over until the whole row is', () => {
    const parent = node('issue', { children: ['writer', 'tester'], kind: 'session' });

    const treeWith = (tester: Partial<TreeNode>): WorkTree =>
      treeOf(parent, node('writer', { ended: 5, state: 'done' }), node('tester', tester));

    const closedIn = (tree: WorkTree): boolean[] =>
      itemOf(tree, parent, 60, () => ({ keepsForks: false, least: 20, lines: 2 }))
        .stages.flat()
        .map(({ isClosed }) => isClosed);

    expect(closedIn(treeWith({}))).toStrictEqual([false, false]);
    expect(closedIn(treeWith({ ended: 9, state: 'done' }))).toStrictEqual([]);
  });
});

describe('crossingsIn', () => {
  it('links a review to the colleague who opened the pull request, and no self-review', () => {
    const tree = treeOf(
      node('theirs', { kind: 'skill', label: '#11 · refute findings', name: 'pr-reviewing' }),
      node('own', { kind: 'skill', label: '#12', name: 'pr-reviewing' }),
      node('self', { kind: 'skill', label: '#11', name: 'pr-self-reviewing' }),
    );
    const pullRequests = {
      11: { author: 'teammate' },
      12: { author: 'nick' },
    };
    expect(crossingsIn({ pullRequests, tree }, 5)).toStrictEqual([
      { author: 'teammate', node: 'theirs', pullRequest: 11, reviewer: 'nick' },
    ]);
  });

  it('links a review a live session runs, whose label is what its skill was given', () => {
    const tree = treeOf(
      node('live', { kind: 'skill', label: '11 --tests none', name: 'pr-peer-reviewing' }),
    );
    expect(crossingsIn({ pullRequests: { 11: { author: 'teammate' } }, tree }, 5)).toMatchObject([
      { node: 'live', pullRequest: 11 },
    ]);
  });
});

describe('numberOf', () => {
  it.each([
    ['#12 · refute findings', 12],
    ['11', 11],
    ['low 107', 107],
    ['--self 12', 12],
    ['expiry window --issue 7', 7],
    ['Lead review of PR 11', 11],
    ['https://github.com/owner/repo/pull/14', 14],
    ['high 814f4a9...c32ab78.', null],
    ['Fix 2 findings', null],
  ])('reads %s', (label, expected) => {
    expect(numberOf({ label, name: 'skill' })).toBe(expected);
  });
});

describe('plainResult', () => {
  it('keeps what an agent says it did', () => {
    expect(plainResult('2 findings fixed', 'Fix PR 12')).toBe('2 findings fixed');
  });

  it('drops the commit an agent names before what it found', () => {
    expect(plainResult('Head: 1fe7a77. Two findings', null)).toBe('Two findings');
  });

  it('shows no code quotes', () => {
    expect(plainResult('I changed `reorder.mts`', null)).toBe('I changed reorder.mts');
  });

  it.each(['', '1. Specs changed', 'Head: c32ab78', '| Row | Verdict |', '{', 'Review PR 12'])(
    'drops "%s"',
    summary => {
      expect(plainResult(summary, 'Review PR 12')).toBeNull();
    },
  );
});

describe('the calls a node made', () => {
  const call = (id: string, over: { detail: string; state?: 'done' | 'held'; tool: string }) =>
    ({
      at: '2026-12-12T20:00:00.000Z',
      developer: 'nick',
      id,
      kind: 'chat.tool',
      seq: 0,
      source: 'sessions',
      ...over,
    }) as const;

  it('keeps them under the agent, or under the developer for their own session', () => {
    const {
      activity: { dossiers },
    } = [
      call('agent-1:call-1', { detail: 'packages/pantry/src/reorder.mts', tool: 'Read' }),
      call('agent-1:call-2', { detail: '.rule-cards/naming.md', tool: 'Read' }),
      call('agent-1:call-3', { detail: 'src/held.mts', tool: 'Edit' }),
      call('agent-1:call-3', { detail: 'src/held.mts', state: 'held', tool: 'Edit' }),
      call('call-4', { detail: 'Open the pull request', tool: 'Bash' }),
    ].reduce((state, event) => reduce(state, event, 0, 0), initialState());
    expect(dossiers['agent-1'].calls.map(({ text }) => text)).toStrictEqual(['reads reorder.mts']);
    expect(dossiers['nick'].calls.map(({ text }) => text)).toStrictEqual(['Open the pull request']);
  });

  it('tells the rule files a reviewer reads as one, however many, beside its other calls', () => {
    const {
      activity: { dossiers },
    } = [
      call('reader:diff', { detail: 'git diff a...b', tool: 'Bash' }),
      ...Array.from({ length: 14 }, (_file, index) =>
        call(`reader:${index}`, { detail: `review-107/rules-${index}.md`, tool: 'Read' }),
      ),
      call('reader:again', { detail: 'review-107/rules-3.md', tool: 'Read' }),
      call('reader:focus', { detail: 'review-107/focus-1.md', tool: 'Read' }),
    ].reduce((state, event) => reduce(state, event, 0, 0), initialState());
    expect(dossiers['reader'].calls.map(({ text }) => text)).toStrictEqual([
      'git diff a...b',
      'reads 15 rule files',
    ]);
  });
});

describe('routeBetween', () => {
  it('goes round the boxes between two points', () => {
    const wall = { h: 8, w: 4, x: 8, y: 0 };
    const path = routeBetween(
      { x: 2, y: 2 },
      { x: 18, y: 2 },
      { h: 12, w: 20, x: 0, y: 0 },
      [wall],
      new Set(),
    );
    const cells = cellsOn(path ?? []).map(cell => cell.split(',').map(Number));
    expect(cells.at(0)).toStrictEqual([2, 2]);
    expect(cells.at(-1)).toStrictEqual([18, 2]);
    expect(cells.some(([x = 0, y = 0]) => x >= 8 && x < 12 && y < 8)).toBe(false);
  });

  it('returns null where the boxes leave no way', () => {
    const wall = { h: 12, w: 4, x: 8, y: 0 };
    expect(
      routeBetween(
        { x: 2, y: 2 },
        { x: 18, y: 2 },
        { h: 12, w: 20, x: 0, y: 0 },
        [wall],
        new Set(),
      ),
    ).toBeNull();
  });
});

describe('isAlongside', () => {
  const taken = new Set(
    cellsOn([
      { x: 0, y: 4 },
      { x: 9, y: 4 },
    ]),
  );

  it('tells a path that shares a stretch of another line', () => {
    expect(
      isAlongside(
        [
          { x: 3, y: 0 },
          { x: 3, y: 4 },
          { x: 6, y: 4 },
        ],
        taken,
      ),
    ).toBe(true);
  });

  it('passes one that only crosses it', () => {
    expect(
      isAlongside(
        [
          { x: 3, y: 0 },
          { x: 3, y: 8 },
        ],
        taken,
      ),
    ).toBe(false);
  });
});

describe('labelSpot', () => {
  const upright = [
    { x: 4, y: 0 },
    { x: 4, y: 9 },
  ];

  it('puts words beside an upright line below a box that will cover what is above', () => {
    const boxes = [{ h: 6, w: 20, x: 8, y: 0 }];
    expect(labelSpot(upright, 10, { boxes, isBlank: () => true, taken: new Set() })).toStrictEqual({
      x: 5,
      y: 6,
    });
  });

  it('puts none where a box takes every row', () => {
    const boxes = [{ h: 12, w: 20, x: 8, y: 0 }];
    expect(
      labelSpot(upright, 10, { boxes, isBlank: () => true, taken: new Set() }),
    ).toBeUndefined();
  });
});

describe('boxToward', () => {
  const at = (id: string, x: number, y: number): PlacedBox => ({ h: 4, id, w: 20, x, y });
  const start = at('start', 40, 10);

  it('moves to the box straight ahead before a nearer one off to the side', () => {
    const boxes = [start, at('aside', 64, 15), at('under', 40, 18)];
    expect(boxToward(boxes, start, 'down')?.id).toBe('under');
    expect(boxToward(boxes, start, 'right')?.id).toBe('aside');
  });

  it('stays where there is nothing that way', () => {
    expect(boxToward([start, at('under', 40, 18)], start, 'up')).toBeNull();
  });
});
