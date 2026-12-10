import type { RulePosture, RuleTier } from '../../agents/rule-scope.mts';
import type { Linter } from 'eslint';

import { postureAt, runsAt, scopeOf } from '../../agents/rule-scope.mts';

import {
  collectRuleMeta,
  DerivedLinterOptions,
  isDisabledEntry,
  requiresProgram,
  withoutTypeProgram,
} from './rule-meta.mts';

export interface TierConfigOptions {
  /**
   * Whether rules that need a type program stay in the tier, along with the parser options that
   * build one.
   *
   * @default false
   */
  readonly includeTypeAware?: boolean;
}

/**
 * Derives the configuration one tier runs from a workspace's full configuration.
 *
 * The tier holds every rule whose scope places it in this tier or an earlier one, so a rule
 * promoted to `edit-safe` is still in the `program-free` net. A rule that needs a type program is
 * dropped unless the caller keeps the program, because building one is the cost the automatic tiers
 * exist to avoid, so the result never substitutes for the full lint anywhere that verifies.
 */
export const toTierConfig = (
  config: readonly Linter.Config[],
  tier: RuleTier,
  { includeTypeAware = false }: TierConfigOptions = {},
): Linter.Config[] => {
  const metaById = collectRuleMeta(config);
  const retains = (ruleId: string): boolean => {
    const meta = metaById.get(ruleId);
    return runsAt(tier, scopeOf(ruleId, meta)) && (includeTypeAware || !requiresProgram(meta));
  };
  const derived = config.map(entry => {
    const stripped = withoutTypeProgram(entry, includeTypeAware);
    if (entry.rules === undefined) {
      return stripped;
    }
    return {
      ...stripped,
      rules: Object.fromEntries(
        Object.entries(entry.rules).filter(
          ([ruleId, ruleEntry]) =>
            ruleEntry !== undefined && (isDisabledEntry(ruleEntry) || retains(ruleId)),
        ),
      ),
    };
  });
  return [...derived, DerivedLinterOptions];
};

export const tierPostures = (
  config: readonly Linter.Config[],
  tier: RuleTier,
): Map<string, RulePosture> =>
  new Map(
    [...collectRuleMeta(config)].map(([ruleId, meta]) => [ruleId, postureAt(tier, ruleId, meta)]),
  );
