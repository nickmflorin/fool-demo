import type { CheckPosture } from '@tooling/monorepo/config/checks';
import { RuleCorpus } from '@tooling/monorepo/config/rules';
import { CardTree, namesLocalRule, RuleLibrary, RuleStem } from '@tooling/monorepo/model';

import type { GitOutcome } from './file-checks.mts';

import { EmptyOutcome } from '../../families/outcome.mts';

import { restage } from './file-checks.mts';

interface RunRuleCardsOptions {
  readonly partlyStaged: readonly string[];
  readonly posture: Exclude<CheckPosture, 'off'>;
  readonly root: string;
  readonly staged: readonly string[];
}

const stemsOf = (staged: readonly string[]): string[] => [
  ...new Set(
    staged.flatMap(path => {
      const stem = namesLocalRule(path) ? null : RuleStem.ofLibraryOrCardPath(path);
      return stem === null ? [] : [stem];
    }),
  ),
];

const cardPathOf = (stem: string): string => `${CardTree.dir}/${stem}${CardTree.suffix}`;

/**
 * Brings the card files of the committed rules a commit stages, a deleted rule's included, in line
 * with the library, and returns null where no committed rule is staged.
 */
export const runRuleCards = ({
  partlyStaged,
  posture,
  root,
  staged,
}: RunRuleCardsOptions): GitOutcome | null => {
  const stems = stemsOf(staged);
  if (stems.length === 0) {
    return null;
  }
  const library = RuleLibrary.at(root, RuleCorpus.Committed);
  if (posture !== 'fix') {
    return {
      outcome: { ...EmptyOutcome, findings: library.cardDriftOf(stems) },
      posture,
      tool: 'rule-cards',
    };
  }
  const partial = new Set(partlyStaged);

  const isPartlyStaged = (stem: string): boolean =>
    partial.has(RuleStem.of(stem).pathIn('rules')) || partial.has(cardPathOf(stem));

  const refusals = stems.flatMap(stem =>
    isPartlyStaged(stem) && library.cardDriftOf([stem]).length > 0
      ? [
          `${RuleStem.of(stem).pathIn('rules')}: its card would change, and the file also has ` +
            'unstaged changes, so nothing was regenerated. Stage the whole file, or run ' +
            `\`yarn rules:build\` and stage ${cardPathOf(stem)}.`,
        ]
      : [],
  );
  const { removed, written } = library.syncCardsOf(stems.filter(stem => !isPartlyStaged(stem)));
  const rewrote = [...written, ...removed];
  if (rewrote.length > 0) {
    restage(rewrote, root);
  }
  return { outcome: { ...EmptyOutcome, findings: refusals, rewrote }, posture, tool: 'rule-cards' };
};
