import type { BoardState, PullRequestRow } from '../state.ts';
import type { TreeNode } from '../tree.ts';

import { lookup } from '../lookup.ts';

/**
 * Describes where one developer's work meets the other's: the node that reviews a pull request the
 * other developer opened.
 */
export interface Crossing {
  author: string;
  node: string;
  pullRequest: number;
  reviewer: string;
}

/**
 * Returns the first number a node's label or name gives after a `#`.
 */
export const numberOf = (node: Pick<TreeNode, 'label' | 'name'>): null | number => {
  const found = /#(\d+)/.exec(`${node.label ?? ''} ${node.name}`)?.[1];
  return found === undefined ? null : Number(found);
};

/**
 * Finds every review of a colleague's pull request started by a moment, oldest first.
 */
export const crossingsIn = (
  {
    pullRequests,
    tree,
  }: Pick<BoardState, 'tree'> & {
    pullRequests: Readonly<Record<number, Pick<PullRequestRow, 'author'>>>;
  },
  display: number,
): Crossing[] =>
  Object.values(tree.nodes)
    .filter(node => node.name === 'pr-reviewing' && node.started <= display)
    .sort((a, b) => a.started - b.started)
    .flatMap(node => {
      const pullRequest = numberOf(node);
      const author = pullRequest === null ? undefined : lookup(pullRequests, pullRequest)?.author;
      return pullRequest === null || author === undefined || author === node.developer
        ? []
        : [{ author, node: node.id, pullRequest, reviewer: node.developer }];
    });
