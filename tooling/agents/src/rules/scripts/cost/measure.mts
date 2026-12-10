import type { TierField } from '@tooling/monorepo/config/context-budget';
import { MeasurementField } from '@tooling/monorepo/config/context-budget';
import type { RuleOperation, RuleReviewer } from '@tooling/monorepo/config/rules';
import { RuleCorpus } from '@tooling/monorepo/config/rules';
import type { IRepository } from '@tooling/monorepo/model';
import { findStems, LibraryRule, readIndex } from '@tooling/monorepo/model';

import {
  representativePaths,
  tokens,
  trackedExtensionsUnder,
} from '../../../context-budget/index.mts';

/**
 * Defines the tier a rule is listed under.
 *
 * The first three are the context budget's own, which charges a rule the `.claude/rules/` index
 * links, since the link is what loads it on a read. The last four are the rules the index does not
 * link, which the budget never charges:
 *
 * 1. **`write-only`**: handed over when a matching file is written or created
 * 2. **`plan-only`**: loaded when a design document starts, on neither a write nor a create
 * 3. **`review-only`**: applied by a review, as a lens under `review-focus/` is, on neither
 * 4. **`hook-only`**: delivered by a hook alone, where no review applies it either
 *
 * A rule naming `plan` beside `write` is listed `write-only`: its plan cost is the budget's
 * `plan-tier` figure.
 */
export const RuleTier = {
  AlwaysOn: 'always-on',
  HookOnly: 'hook-only',
  PlanOnly: 'plan-only',
  ReviewOnly: 'review-only',
  Scoped: 'scoped',
  Universal: 'universal',
  WriteOnly: 'write-only',
} as const;

/**
 * Defines one tier a rule is listed under.
 */
export type RuleTier = (typeof RuleTier)[keyof typeof RuleTier];

const BudgetTiers: Record<TierField, RuleTier> = {
  [MeasurementField.AlwaysOn]: RuleTier.AlwaysOn,
  [MeasurementField.Scoped]: RuleTier.Scoped,
  [MeasurementField.Universal]: RuleTier.Universal,
};

/**
 * Defines one rule as the listing prints it.
 */
export interface RuleCost {
  /**
   * The library file's size in bytes.
   */
  readonly bytes: number;
  readonly description: string;
  /**
   * The count of representative file kinds whose path the rule's globs match.
   */
  readonly kinds: number;
  readonly operations: readonly RuleOperation[];
  /**
   * The globs the rule attaches on, or null where it declares none and so attaches everywhere.
   */
  readonly paths: null | readonly string[];
  readonly review: readonly RuleReviewer[];
  /**
   * The rule's path under the library.
   */
  readonly rule: string;
  readonly tier: RuleTier;
  /**
   * The library file's size in tokens, estimated the way the context budget estimates it.
   */
  readonly tokens: number;
  /**
   * The wiki page's size in bytes, or null where the rule has no page.
   */
  readonly wiki: null | number;
}

/**
 * Defines what the listing knows about one rule beside the rule itself.
 */
interface TierOfRuleOptions {
  /**
   * Whether the `.claude/rules/` index links the rule, which is what loads it on a read whatever
   * its `operations` say.
   */
  readonly isLinked: boolean;
}

const tierOfRule = (rule: LibraryRule, { isLinked }: TierOfRuleOptions): RuleTier => {
  if (isLinked) {
    return BudgetTiers[rule.frontMatter.budgetTier];
  }
  if (rule.attachment.onCreate) {
    return RuleTier.WriteOnly;
  }
  if (rule.attachment.onPlan) {
    return RuleTier.PlanOnly;
  }
  return rule.isReviewed ? RuleTier.ReviewOnly : RuleTier.HookOnly;
};

/**
 * Measures every committed rule in the library, largest first.
 */
export const ruleCosts = (repository: IRepository): RuleCost[] => {
  const { entries } = readIndex(repository);
  const rules = findStems('rules', repository.root).stems.map(stem =>
    LibraryRule.at(repository.root, { corpus: RuleCorpus.Committed, stem }),
  );
  const paths = representativePaths(
    rules.map(rule => rule.scopedGlobs),
    { carriedExtensions: trackedExtensionsUnder(repository.root) },
  );
  return rules
    .map(
      (rule): RuleCost => ({
        bytes: rule.bytes,
        description: rule.description,
        kinds: paths.filter(path => rule.attachesTo(path)).length,
        operations: rule.operations,
        paths: rule.globs,
        review: rule.review,
        rule: rule.ruleStem.libraryRelativePath,
        tier: tierOfRule(rule, { isLinked: entries.has(rule.stem) }),
        tokens: tokens(rule.bytes),
        wiki: rule.hasWikiFile ? rule.wikiFile.bytes : null,
      }),
    )
    .sort((left, right) => right.bytes - left.bytes || left.rule.localeCompare(right.rule));
};
