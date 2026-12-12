import { describe, expect, it } from 'vitest';

import { parsePlan } from '../../mission-control/src/tour/plan.ts';
import { problemsOf } from '../../mission-control/src/tour/problems.ts';

type Source = Parameters<typeof problemsOf>[1];

const baseScene = {
  audio: '',
  cues: [{ at: 0, cue: 'c' }],
  id: 'intro',
  seconds: 10,
  title: 'Intro',
};

/**
 * Describes a plan before it is read, whose scenes may be wrong.
 */
interface UnreadPlan {
  repository: string;
  scenes: object[];
}

const withScene = (changes: object): UnreadPlan => ({
  repository: 'repo',
  scenes: [{ ...baseScene, ...changes }],
});

const withCue = (changes: object): UnreadPlan =>
  withScene({ cues: [{ at: 0, cue: 'c', ...changes }] });

describe('parsePlan', () => {
  it('fills in what a plan leaves out', () => {
    expect(parsePlan(JSON.stringify(withCue({ open: { file: 'a.ts' }, tree: {} })))).toStrictEqual({
      repository: 'repo',
      scenes: [
        {
          ...baseScene,
          cues: [
            {
              at: 0,
              cue: 'c',
              open: { file: 'a.ts', highlight: [], top: 1 },
              tree: { expand: [], highlight: [], scroll: false, stagger: 0 },
            },
          ],
        },
      ],
    });
  });

  it('keeps what a plan gives', () => {
    const open = { file: 'a.ts', highlight: [[2, 4]], outline: [1, 9], top: 3 };
    const tree = { expand: ['src'], highlight: ['src/a.ts'], scroll: true, stagger: 0.5 };
    expect(
      parsePlan(JSON.stringify(withCue({ open, tree })))
        .scenes.at(0)
        ?.cues.at(0),
    ).toStrictEqual({ at: 0, cue: 'c', open, tree });
  });

  it.each<[string, object, string]>([
    ['an unknown plan field', { ...withScene({}), extra: 1 }, 'extra'],
    ['an unknown cue field', withCue({ colour: 'red' }), 'colour'],
    ['an unknown tree field', withCue({ tree: { speed: 2 } }), 'speed'],
    ['a missing repository', { scenes: [baseScene] }, 'repository'],
    ['no scenes', { repository: 'repo', scenes: [] }, 'scenes'],
    ['a scene of no length', withScene({ seconds: 0 }), 'scenes.0.seconds'],
    ['a scene id with a space', withScene({ id: 'a b' }), 'scenes.0.id'],
    ['a cue before the scene starts', withCue({ at: -1 }), 'scenes.0.cues.0.at'],
    ['a negative stagger', withCue({ tree: { stagger: -1 } }), 'scenes.0.cues.0.tree.stagger'],
    [
      'a marked line 0',
      withCue({ open: { file: 'a.ts', highlight: [[0, 2]] } }),
      'scenes.0.cues.0.open.highlight.0.0',
    ],
    [
      'an empty outline',
      withCue({ open: { file: 'a.ts', outline: [] } }),
      'scenes.0.cues.0.open.outline',
    ],
  ])('refuses %s, naming the field', (_label, plan, field) => {
    expect(() => parsePlan(JSON.stringify(plan))).toThrow('This is not a tour plan');
    expect(() => parsePlan(JSON.stringify(plan))).toThrow(field);
  });
});

const lineCounts: Partial<Record<string, number>> = { 'src/a.ts': 10 };

const source: Source = {
  files: ['README.md', 'src/a.ts', 'src/lib/b.ts'],
  read: path => Array.from({ length: lineCounts[path] ?? 3 }, (_, index) => `line ${index + 1}`),
};

const problemsFor = (cues: readonly object[], height = 10, seconds = 10): string[] =>
  problemsOf(parsePlan(JSON.stringify(withScene({ cues, seconds }))), source, height);

describe('problemsOf', () => {
  it('finds nothing in a sound plan', () => {
    expect(
      problemsFor([
        { at: 0, cue: 'tree', tree: { expand: ['src'], highlight: ['src/lib', 'README.md'] } },
        { at: 4, cue: 'file', open: { file: 'src/a.ts', highlight: [[2, 4]], top: 1 } },
        { at: 10, cue: 'end', open: { file: 'src/lib/b.ts', outline: [1, 3] } },
      ]),
    ).toStrictEqual([]);
  });

  it.each<[string, object, string]>([
    [
      'a file git does not track',
      { open: { file: 'nope.ts' } },
      'scene intro, c: nope.ts is not a tracked file',
    ],
    [
      'a folder git does not track',
      { tree: { expand: ['docs'] } },
      'scene intro, c: docs is not a tracked folder',
    ],
    [
      'a file named as a folder to open',
      { tree: { expand: ['src/a.ts'] } },
      'scene intro, c: src/a.ts is not a tracked folder',
    ],
    [
      'an entry git does not track',
      { tree: { highlight: ['src/missing.ts'] } },
      'scene intro, c: src/missing.ts is not tracked',
    ],
  ])('names %s', (_label, cue, problem) => {
    expect(problemsFor([{ at: 1, cue: 'c', ...cue }])).toStrictEqual([problem]);
  });

  it('names a line past the end of the file, however it is asked for', () => {
    expect(
      problemsFor([
        { at: 1, cue: 'c', open: { file: 'src/lib/b.ts', highlight: [[2, 9]], top: 5 } },
      ]),
    ).toStrictEqual([
      'scene intro, c: src/lib/b.ts has 3 lines, so no line 5',
      'scene intro, c: src/lib/b.ts has 3 lines, so no line 9',
    ]);
  });

  it('names a range that runs backwards', () => {
    expect(
      problemsFor([{ at: 1, cue: 'c', open: { file: 'src/a.ts', highlight: [[4, 2]] } }]),
    ).toStrictEqual(['scene intro, c: src/a.ts: the range 4 to 2 runs backwards']);
  });

  it('names a marked range the panel is too short to show', () => {
    expect(
      problemsFor([{ at: 1, cue: 'c', open: { file: 'src/a.ts', highlight: [[8, 9]] } }], 3),
    ).toStrictEqual(['scene intro, c: src/a.ts: lines 8 to 9 are marked but not on screen']);
  });

  it('names a marked range an outline leaves out', () => {
    expect(
      problemsFor([
        { at: 1, cue: 'c', open: { file: 'src/a.ts', highlight: [[3, 4]], outline: [1, 5] } },
      ]),
    ).toStrictEqual(['scene intro, c: src/a.ts: lines 3 to 4 are marked but not on screen']);
  });

  it('names a cue past the end of its scene', () => {
    expect(problemsFor([{ at: 11, cue: 'late' }])).toStrictEqual([
      "scene intro, late: starts at 11 s, after the scene's end",
    ]);
  });

  it('names a cue that starts before the one ahead of it', () => {
    expect(
      problemsFor([
        { at: 5, cue: 'first' },
        { at: 3, cue: 'second' },
      ]),
    ).toStrictEqual(['scene intro, second: starts before the cue ahead of it']);
  });
});
