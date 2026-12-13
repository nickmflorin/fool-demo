import type { Item } from './layout.ts';
import type { TreeNode, WorkTree } from '../tree.ts';

import { nodeAt } from '../flow.ts';
import { busy, lastTouched, waiting } from '../tree.ts';

/**
 * Defines the display seconds a finished branch keeps its full box, so its result is read before it
 * shrinks.
 */
const LingerSeconds = 2;

/**
 * Defines the display seconds an open session goes with nothing at work before it counts as idle.
 * It is long, since a session pauses between one agent and the next.
 */
const IdleSeconds = 12;

const RefuterType = 'pr-finding-refuter';

/**
 * Lists what a node did by a moment: the steps it took itself, and what it forked.
 */
export const startedBy = (
  tree: WorkTree,
  node: TreeNode,
  display: number,
): { forks: TreeNode[]; steps: TreeNode[] } =>
  node.children.reduce<{ forks: TreeNode[]; steps: TreeNode[] }>(
    (started, id) => {
      const child = nodeAt(tree, id);
      if (child === undefined || child.started > display) {
        return started;
      }
      switch (child.kind) {
        case 'agent':
        case 'session':
        case 'skill':
          started.forks.push(child);
          break;
        case 'step':
          started.steps.push(child);
      }
      return started;
    },
    { forks: [], steps: [] },
  );

/**
 * Tells whether whoever ran a skill went on to something else after the last of what it forked. A
 * live session leaves a skill open until its turn ends, whatever it does next.
 */
const isLeftBehind = (tree: WorkTree, skill: TreeNode, display: number): boolean => {
  const parent = skill.parent === null ? undefined : nodeAt(tree, skill.parent);
  if (parent === undefined || startedBy(tree, skill, display).forks.length === 0) {
    return false;
  }
  const touched = lastTouched(tree, skill.id);
  return (
    display - touched >= LingerSeconds &&
    startedBy(tree, parent, display).forks.some(({ started }) => started > touched)
  );
};

/**
 * Tells whether a branch is over, with nothing left running under it, or an open session has
 * nothing to do.
 */
export const isQuiet = (tree: WorkTree, node: TreeNode, display: number): boolean => {
  if (busy(tree, node.id) || waiting(tree, node.id)) {
    return false;
  }
  if (node.ended !== null) {
    return tree.finished !== null || display - node.ended >= LingerSeconds;
  }
  switch (node.kind) {
    case 'agent':
    case 'step':
      return false;
    case 'session':
      return display - lastTouched(tree, node.id) >= IdleSeconds;
    case 'skill':
      return isLeftBehind(tree, node, display);
  }
};

/**
 * Groups forks by when they ran: what started while another was still at work is beside it, and
 * what started once those were over is the next stage.
 */
const byTime = (forks: readonly TreeNode[]): TreeNode[][] =>
  forks.reduce<TreeNode[][]>((stages, fork) => {
    const last = stages.at(-1);
    if (last?.some(({ ended }) => ended === null || ended > fork.started) === true) {
      last.push(fork);
    } else {
      stages.push([fork]);
    }
    return stages;
  }, []);

/**
 * Groups a node's forks into the stages the chart draws one under another. A review's refuters
 * follow its readers, however the two overlap.
 */
export const stagesUnder = (tree: WorkTree, node: TreeNode, display: number): TreeNode[][] => {
  const { forks } = startedBy(tree, node, display);
  switch (node.kind) {
    case 'agent':
      return [
        forks.filter(({ name }) => name !== RefuterType),
        forks.filter(({ name }) => name === RefuterType),
      ].filter(stage => stage.length > 0);
    case 'session':
    case 'skill':
      return byTime(forks);
    case 'step':
      return [];
  }
};

/**
 * Defines what a node's box needs, which only the drawing knows: the width its name takes, how many
 * lines it has to say, and whether its finished forks keep boxes of their own.
 */
export type Measure = (
  node: TreeNode,
  isClosed: boolean,
) => Pick<Item, 'keepsForks' | 'least' | 'lines'>;

/**
 * Turns a node and everything it forked into what the layout places. Work that is over keeps its
 * place while what it ran beside goes on, so nothing moves until the whole row is over.
 */
export const itemOf = (
  tree: WorkTree,
  node: TreeNode,
  display: number,
  measure: Measure,
  keepsPlace = false,
): Item => {
  const isDone = node.parent !== null && isQuiet(tree, node, display);
  const isClosed = isDone && !keepsPlace;
  return {
    id: node.id,
    isClosed,
    isDone,
    stages: isClosed
      ? []
      : stagesUnder(tree, node, display).map(stage =>
          stage.map(fork =>
            itemOf(
              tree,
              fork,
              display,
              measure,
              keepsPlace ||
                (node.parent !== null && stage.some(beside => !isQuiet(tree, beside, display))),
            ),
          ),
        ),
    touched: isClosed ? lastTouched(tree, node.id) : node.started,
    ...measure(node, isClosed),
  };
};
