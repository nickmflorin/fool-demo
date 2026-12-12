import type { OpenFile, TourScene } from './plan.ts';

import { foldersOf } from './tree.ts';

/**
 * Defines what a scene shows at one instant.
 */
export interface SceneView {
  file: null | OpenFile;
  /**
   * The entries marked so far.
   */
  marked: readonly string[];
  open: readonly string[];
  /**
   * Every entry the tree makes room for, those still to be marked included, so no row moves as a
   * mark lands.
   */
  pinned: readonly string[];
  /**
   * How far the tree has scrolled, from 0 to 1, or null where it stands still.
   */
  scrolled: null | number;
}

type Cue = TourScene['cues'][number];

/**
 * Defines how long a scroll stands still at each of its ends, in seconds.
 */
const ScrollRest = 1;

/**
 * Defines the share of a stagger that adding up times can lose, so a mark lands at its own instant.
 */
const Rounding = 1e-6;

const shareOf = (seconds: number, length: number): number =>
  Math.max(0, Math.min(1, (seconds - ScrollRest) / Math.max(0.001, length - 2 * ScrollRest)));

const opened = (paths: readonly string[], within: readonly string[]): string[] => [
  ...new Set([...paths, ...[...paths, ...within].flatMap(foldersOf)]),
];

/**
 * Returns what a scene shows a number of seconds in: the state each cue up to then left. Opening a
 * file marks it in the tree, with its folders open around it.
 */
export const viewAt = ({ cues, seconds: end }: TourScene, seconds: number): SceneView => {
  const past = cues.filter(cue => cue.at <= seconds);
  const latest = past.at(-1);
  const tree = past.findLast(cue => cue.tree !== undefined);
  const file = past.findLast(cue => cue.open !== undefined)?.open ?? null;
  const expand = tree?.tree?.expand ?? [];
  if (tree?.tree !== undefined && tree === latest) {
    const { highlight, scroll, stagger } = tree.tree;
    const since = seconds - tree.at;
    return {
      file,
      marked:
        stagger === 0 ? highlight : highlight.slice(0, Math.floor(since / stagger + Rounding) + 1),
      open: opened(expand, highlight),
      pinned: highlight,
      scrolled: scroll ? shareOf(since, (cues[past.length]?.at ?? end) - tree.at) : null,
    };
  }
  const files = file === null ? [] : [file.file];
  return { file, marked: files, open: opened(expand, files), pinned: files, scrolled: null };
};

const marksOf = ({ at, tree }: Cue, until: number): number[] =>
  (tree?.highlight ?? [])
    .map((_entry, index) => at + index * (tree?.stagger ?? 0))
    .filter(mark => mark < until);

/**
 * Returns every instant a scene changes at, a scroll's steps left out.
 */
export const changesOf = ({ cues, seconds }: TourScene): number[] =>
  [
    ...new Set(
      cues.flatMap((cue, index) => [cue.at, ...marksOf(cue, cues[index + 1]?.at ?? seconds)]),
    ),
  ].filter(at => at > 0);
