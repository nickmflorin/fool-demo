import { describe, expect, it } from 'vitest';

import type { TourScene } from '../../mission-control/src/tour/plan.ts';
import type { TreeRow } from '../../mission-control/src/tour/tree.ts';

import { fileRows } from '../../mission-control/src/tour/file-rows.ts';
import { parsePlan } from '../../mission-control/src/tour/plan.ts';
import {
  fittedRows,
  foldersOf,
  scrolledRows,
  tourTree,
} from '../../mission-control/src/tour/tree.ts';
import { changesOf, viewAt } from '../../mission-control/src/tour/view.ts';

const sceneOf = (cues: readonly object[], seconds = 10): TourScene => {
  const scene = parsePlan(
    JSON.stringify({
      repository: 'repo',
      scenes: [{ audio: '', cues, id: 'intro', seconds, title: 'Intro' }],
    }),
  ).scenes.at(0);
  if (scene === undefined) {
    throw new Error('The plan holds no scene');
  }
  return scene;
};

const treeCue = (at: number, tree: object): { at: number; cue: string; tree: object } => ({
  at,
  cue: `tree ${at}`,
  tree,
});

const openCue = (
  at: number,
  file: string,
): { at: number; cue: string; open: { file: string } } => ({
  at,
  cue: `open ${at}`,
  open: { file },
});

const entries = ['src/a.ts', 'src/b.ts', 'src/lib/c.ts', 'README.md'];

describe('viewAt', () => {
  it('shows nothing before the first cue', () => {
    expect(viewAt(sceneOf([treeCue(2, { highlight: entries })]), 1)).toStrictEqual({
      file: null,
      marked: [],
      open: [],
      pinned: [],
      scrolled: null,
    });
  });

  it('holds a cue state until the next cue', () => {
    const scene = sceneOf([
      treeCue(1, { expand: ['src'], highlight: ['src/a.ts'] }),
      openCue(5, 'src/b.ts'),
    ]);
    expect(viewAt(scene, 1)).toStrictEqual(viewAt(scene, 4.9));
    expect(viewAt(scene, 4.9)).toStrictEqual({
      file: null,
      marked: ['src/a.ts'],
      open: ['src'],
      pinned: ['src/a.ts'],
      scrolled: null,
    });
  });

  it('opens a file by marking it, with its folders open and the last tree kept', () => {
    expect(
      viewAt(sceneOf([treeCue(1, { expand: ['docs'] }), openCue(5, 'src/lib/c.ts')]), 7),
    ).toStrictEqual({
      file: { file: 'src/lib/c.ts', highlight: [], top: 1 },
      marked: ['src/lib/c.ts'],
      open: ['docs', 'src', 'src/lib'],
      pinned: ['src/lib/c.ts'],
      scrolled: null,
    });
  });

  it('keeps the file open through a later tree cue', () => {
    expect(
      viewAt(sceneOf([openCue(1, 'src/a.ts'), treeCue(3, { highlight: ['README.md'] })]), 4),
    ).toStrictEqual({
      file: { file: 'src/a.ts', highlight: [], top: 1 },
      marked: ['README.md'],
      open: [],
      pinned: ['README.md'],
      scrolled: null,
    });
  });

  it('opens the folders around every entry a tree cue marks', () => {
    expect(viewAt(sceneOf([treeCue(0, { highlight: ['src/lib/c.ts'] })]), 0).open).toStrictEqual([
      'src',
      'src/lib',
    ]);
  });

  it('marks staggered entries one after another at their instants, and keeps them', () => {
    const scene = sceneOf([treeCue(1.2, { highlight: entries, stagger: 0.1 })]);
    expect(viewAt(scene, 1.2).marked).toStrictEqual(entries.slice(0, 1));
    expect(viewAt(scene, 1.29).marked).toStrictEqual(entries.slice(0, 1));
    expect(viewAt(scene, 1.4).marked).toStrictEqual(entries.slice(0, 3));
    expect(viewAt(scene, 1.5).marked).toStrictEqual(entries);
    expect(viewAt(scene, 9).marked).toStrictEqual(entries);
  });

  it('pins every entry of a stagger from the start', () => {
    const scene = sceneOf([treeCue(1, { highlight: entries, stagger: 2 })]);
    expect(viewAt(scene, 1).pinned).toStrictEqual(entries);
    expect(viewAt(scene, 1).marked).toStrictEqual(entries.slice(0, 1));
  });

  it('marks every entry at once without a stagger', () => {
    expect(viewAt(sceneOf([treeCue(1, { highlight: entries })]), 1).marked).toStrictEqual(entries);
  });

  it('stands still unless the cue scrolls', () => {
    expect(viewAt(sceneOf([treeCue(0, { highlight: entries })]), 5).scrolled).toBeNull();
  });

  it.each<[string, number, number]>([
    ['at the cue', 0, 0],
    ['while resting at the top', 1, 0],
    ['halfway', 3, 0.5],
    ['while resting at the bottom', 5, 1],
  ])('scrolls from 0 to 1 until the next cue, %s', (_label, seconds, share) => {
    expect(
      viewAt(
        sceneOf([treeCue(0, { expand: ['src'], scroll: true }), openCue(6, 'README.md')]),
        seconds,
      ).scrolled,
    ).toBeCloseTo(share);
  });

  it('scrolls until the end of the scene when the cue is the last', () => {
    const scene = sceneOf([treeCue(0, { expand: ['src'], scroll: true })], 10);
    expect(viewAt(scene, 5).scrolled).toBeCloseTo(0.5);
    expect(viewAt(scene, 10).scrolled).toBeCloseTo(1);
  });
});

describe('changesOf', () => {
  it('lists every cue and mark instant, none at 0, marks cut off by the next cue left out', () => {
    expect(
      changesOf(
        sceneOf([
          treeCue(0, { highlight: ['a', 'b', 'c', 'd'], stagger: 1 }),
          openCue(2.5, 'src/a.ts'),
        ]),
      ),
    ).toStrictEqual([1, 2, 2.5]);
  });

  it('cuts the last cue marks off at the scene end', () => {
    const highlight = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    expect(changesOf(sceneOf([treeCue(4, { highlight, stagger: 1 })]))).toStrictEqual([
      4, 5, 6, 7, 8, 9,
    ]);
  });

  it('lists an instant once, where marks land together', () => {
    expect(changesOf(sceneOf([treeCue(3, { highlight: ['a', 'b', 'c'] })]))).toStrictEqual([3]);
  });

  it('is empty for a scene whose only cue is at 0', () => {
    expect(changesOf(sceneOf([openCue(0, 'README.md')]))).toStrictEqual([]);
  });
});

const names = (rows: readonly TreeRow[]): string[] =>
  rows.map(row => (row.kind === 'entry' ? row.path : `+${row.count}`));

const padded = (count: number): string[] =>
  Array.from({ length: count }, (_, index) => `src/f${String(index + 1).padStart(2, '0')}.ts`);

describe('foldersOf', () => {
  it.each<[string, string, string[]]>([
    ['a nested file', 'src/lib/c.ts', ['src', 'src/lib']],
    ['a file at the root', 'README.md', []],
  ])('lists the folders of %s, outermost first', (_label, path, folders) => {
    expect(foldersOf(path)).toStrictEqual(folders);
  });
});

describe('tourTree', () => {
  const tree = tourTree(['b.ts', 'src/z.ts', 'src/a.ts', 'README.md', 'src/lib/c.ts', 'a/x.ts']);

  it('lists folders before files, each by name', () => {
    expect(tree.get('')?.map(({ name }) => name)).toStrictEqual(['a', 'src', 'README.md', 'b.ts']);
    expect(tree.get('src')?.map(({ name }) => name)).toStrictEqual(['lib', 'a.ts', 'z.ts']);
  });

  it('describes each entry by its path and kind', () => {
    expect(tree.get('src/lib')).toStrictEqual([
      { isFolder: false, name: 'c.ts', path: 'src/lib/c.ts' },
    ]);
    expect(tree.get('')?.at(1)).toStrictEqual({ isFolder: true, name: 'src', path: 'src' });
  });

  it('holds a listing for the root and every folder, and none for a file', () => {
    expect([...tree.keys()].toSorted()).toStrictEqual(['', 'a', 'src', 'src/lib']);
  });
});

describe('fittedRows', () => {
  const tree = tourTree([...padded(6), 'a.ts', 'b.ts', 'c.ts']);

  it('shows every listing whole where the height allows', () => {
    expect(names(fittedRows(tree, new Set(['src']), new Set(), 20))).toStrictEqual([
      'src',
      ...padded(6),
      'a.ts',
      'b.ts',
      'c.ts',
    ]);
  });

  it('never exceeds the height, keeps every pinned entry and counts what it leaves out', () => {
    expect(names(fittedRows(tree, new Set(['src']), new Set(['src/f05.ts']), 6))).toStrictEqual([
      'src',
      'src/f01.ts',
      'src/f05.ts',
      '+4',
      '+3',
    ]);
  });

  it('never draws a count of one, showing the entry instead', () => {
    const flat = tourTree(['a.ts', 'b.ts', 'c.ts', 'd.ts']);
    expect(names(fittedRows(flat, new Set(), new Set(), 3))).toStrictEqual(['a.ts', 'b.ts', '+2']);
  });

  it('cuts to the height when the pinned entries alone do not fit', () => {
    const flat = tourTree(['a.ts', 'b.ts', 'c.ts', 'd.ts']);
    expect(fittedRows(flat, new Set(), new Set(['a.ts', 'b.ts', 'c.ts', 'd.ts']), 2)).toHaveLength(
      2,
    );
  });

  it('marks an open folder and gives each row its depth', () => {
    expect(fittedRows(tree, new Set(['src']), new Set(), 20).slice(0, 2)).toStrictEqual([
      { depth: 0, isFolder: true, isOpen: true, kind: 'entry', name: 'src', path: 'src' },
      {
        depth: 1,
        isFolder: false,
        isOpen: false,
        kind: 'entry',
        name: 'f01.ts',
        path: 'src/f01.ts',
      },
    ]);
  });
});

describe('scrolledRows', () => {
  const tree = tourTree([...padded(10), 'a.ts']);
  const open = new Set(['src']);

  it.each<[string, number, string[]]>([
    ['the top at 0', 0, ['src', 'src/f01.ts', 'src/f02.ts', 'src/f03.ts', 'src/f04.ts']],
    ['the middle at 0.5', 0.5, padded(8).slice(3)],
    ['the end of the open listing at 1', 1, [...padded(10).slice(7), 'a.ts']],
  ])('shows %s', (_label, share, expected) => {
    expect(names(scrolledRows(tree, open, share, 5))).toStrictEqual(expected);
  });
});

describe('fileRows', () => {
  it('shows the lines from the top on, as many as the height', () => {
    expect(fileRows({ top: 3 }, 10, 4)).toStrictEqual(
      [3, 4, 5, 6].map(line => ({ kind: 'line', line })),
    );
  });

  it('stops at the last line', () => {
    expect(fileRows({ top: 9 }, 10, 5)).toStrictEqual(
      [9, 10].map(line => ({ kind: 'line', line })),
    );
  });

  it('shows nothing from a top past the end', () => {
    expect(fileRows({ top: 12 }, 10, 5)).toStrictEqual([]);
  });

  it('shows an outline sorted and without repeats, a gap counted between its lines', () => {
    expect(fileRows({ outline: [10, 2, 10, 20], top: 1 }, 12, 10)).toStrictEqual([
      { count: 1, kind: 'gap' },
      { kind: 'line', line: 2 },
      { count: 7, kind: 'gap' },
      { kind: 'line', line: 10 },
      { count: 2, kind: 'gap' },
    ]);
  });

  it('shows no gap before a first line or after a last one', () => {
    expect(fileRows({ outline: [1, 3], top: 1 }, 3, 10)).toStrictEqual([
      { kind: 'line', line: 1 },
      { count: 1, kind: 'gap' },
      { kind: 'line', line: 3 },
    ]);
  });

  it('cuts an outline to the height', () => {
    expect(fileRows({ outline: [10, 2], top: 1 }, 12, 3)).toStrictEqual([
      { count: 1, kind: 'gap' },
      { kind: 'line', line: 2 },
      { count: 7, kind: 'gap' },
    ]);
  });
});
