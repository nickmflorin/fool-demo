import type { FencedSnippet } from '@tooling/lib/markdown';

import type { ILibraryRule } from '../types.mts';

import { Paths } from '../../../config/paths.mts';

import { gatedStemsFor, isGatedStem } from './gates/index.mts';

/**
 * Defines the trees whose markdown no `fence` rule reaches: the rule library, its read index, its
 * Copilot mirror and the practices wiki.
 *
 * A code block there is a rule's own example, and a `Disallowed` one breaks the rule on purpose.
 */
const RuleTrees = [
  Paths['rule-library'].withTrailingSlash,
  Paths.rules.withTrailingSlash,
  Paths.github.instructions.withTrailingSlash,
  Paths.docs.practices.withTrailingSlash,
] as const;

/**
 * Reports whether a path sits in a tree whose markdown no `fence` rule reaches.
 *
 * @param {string} repoPath The path, relative to its checkout.
 *
 * @returns {boolean}
 *   True for a path under the rule library, its index, its mirror or the practices wiki.
 */
export const isRuleTreePath = (repoPath: string): boolean =>
  RuleTrees.some(tree => repoPath.startsWith(tree));

const snippetPathOf = ({ extension }: FencedSnippet): string => `snippet.${extension}`;

/**
 * Lists the rules a markdown page's code blocks select: each rule naming `fence` with a glob that
 * names no folder and matches a block's file type that its `excludePaths` does not, where a rule
 * with a construct gate is selected only by a block that carries its construct.
 *
 * @param {readonly ILibraryRule[]} entries The library to select from.
 * @param {readonly FencedSnippet[]} snippets The page's code blocks.
 *
 * @returns {ILibraryRule[]} The selected rules, each once, in library order.
 */
export const fenceRulesFor = (
  entries: readonly ILibraryRule[],
  snippets: readonly FencedSnippet[],
): ILibraryRule[] => {
  const exercising = snippets.map(snippet => {
    const fileName = snippetPathOf(snippet);
    return {
      exercised: new Set(gatedStemsFor({ repoPath: fileName, text: snippet.code })),
      fileName,
    };
  });
  return entries.filter(
    entry =>
      entry.isFenceEligible &&
      exercising.some(
        ({ exercised, fileName }) =>
          entry.matchesFileName(fileName) &&
          (!isGatedStem(entry.stem) || exercised.has(entry.stem)),
      ),
  );
};
