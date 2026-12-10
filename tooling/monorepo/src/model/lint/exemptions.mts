import { ChangedLineExemptRules } from '../../config/lint.mts';

const ExemptRuleIds: ReadonlySet<string> = new Set(ChangedLineExemptRules);

/**
 * Checks whether a rule's warnings are exempt from failing a check for falling on a line the
 * change touched.
 */
export const isExemptFromChangedLines = (ruleId: null | string | undefined): boolean =>
  typeof ruleId === 'string' && ExemptRuleIds.has(ruleId);
