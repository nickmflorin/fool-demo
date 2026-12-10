import type { IRepository } from '../model/index.mts';

import {
  committedRuleStems,
  idModuleErrors,
  IdModulePaths,
  renderRuleIds,
} from '../claude/id-modules.mts';
import { RuleIdKeys } from '../config/rules.mts';

/**
 * Lists the ways the rule identifiers differ from the committed rules of the library: a module that
 * does not match its render, and a key override naming a rule the library does not hold.
 */
export const checkRuleIds = (
  repository: Pick<IRepository, 'committedRules' | 'resolve'>,
): string[] => {
  const stems = committedRuleStems(repository);
  const tracked = new Set(stems);
  return [
    ...idModuleErrors(repository, {
      name: 'RuleId',
      path: IdModulePaths.rule,
      render: () => renderRuleIds(stems, RuleIdKeys),
      subject: 'rules',
    }),
    ...Object.keys(RuleIdKeys)
      .filter(stem => !tracked.has(stem))
      .map(
        stem =>
          `${stem}: RuleIdKeys overrides a rule the library does not hold; remove the entry from ` +
          'tooling/monorepo/src/config/rules.mts',
      ),
  ];
};
