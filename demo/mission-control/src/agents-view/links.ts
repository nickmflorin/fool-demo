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
 * Defines the skills that review a colleague's pull request.
 */
const PeerReviews: ReadonlySet<string> = new Set(['pr-peer-reviewing', 'pr-reviewing']);

/**
 * Tells whether a node reviews a colleague's pull request.
 */
export const isPeerReview = ({ name }: Pick<TreeNode, 'name'>): boolean => PeerReviews.has(name);

/**
 * Tells whether a node reviews a pull request, its own author's or a colleague's.
 */
export const isReview = (node: Pick<TreeNode, 'name'>): boolean =>
  node.name === 'pr-self-reviewing' || isPeerReview(node);

/**
 * Defines the ways a label names an issue or a pull request, the surest first. A live session hands
 * a skill the bare number, with or without flags around it.
 */
const Numbers = [
  /#(\d+)/,
  /\/(?:pull|issues)\/(\d+)/,
  /\b(?:PR|pull request|issue)\s+(\d+)/i,
  /^(?:(?:--\S+|low|medium|high|xhigh|max)\s+)*(\d+)(?:\s|$)/,
] as const;

/**
 * Returns the number of the issue or the pull request a node's label or name gives.
 */
export const numberOf = (node: Pick<TreeNode, 'label' | 'name'>): null | number => {
  const text = `${node.label ?? ''} ${node.name}`.trim();
  const found = Numbers.map(pattern => pattern.exec(text)?.at(1)).find(
    number => number !== undefined,
  );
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
    .filter(node => isPeerReview(node) && node.started <= display)
    .sort((a, b) => a.started - b.started)
    .flatMap(node => {
      const pullRequest = numberOf(node);
      const author = pullRequest === null ? undefined : lookup(pullRequests, pullRequest)?.author;
      return pullRequest === null || author === undefined || author === node.developer
        ? []
        : [{ author, node: node.id, pullRequest, reviewer: node.developer }];
    });
