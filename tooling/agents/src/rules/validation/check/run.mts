import { designDocumentDirectoryErrors } from '@tooling/docs/journal';
import { runValidator } from '@tooling/lib/validator';
import { RuleCorpus } from '@tooling/monorepo/config/rules';
import type { IRepository } from '@tooling/monorepo/model';
import { checkRuleIds } from '@tooling/monorepo/rules/rule-ids';

import { planTierCapErrors } from '../../../context-budget/index.mts';
import { loadEnforcers } from '../../parity/enforcers.mts';
import { parityFindings } from '../../parity/validate.mts';

/**
 * Runs every rule check over a repository's committed and local rules, and answers the exit code.
 *
 * @param {IRepository} repository The repository to read from.
 *
 * @returns {Promise<number>} Zero where no rule check reports an error on the committed rules.
 */
export const runRulesCheck = async (repository: IRepository): Promise<number> => {
  const findings = parityFindings(repository.root, await loadEnforcers(repository.root));
  const { cardDefects, designUnitDefects } = repository.library(RuleCorpus.Committed);
  const local = repository.library(RuleCorpus.Local);
  return runValidator({
    ...findings,
    errors: [
      ...findings.errors,
      ...planTierCapErrors(repository.root),
      ...designDocumentDirectoryErrors(repository.root),
      ...checkRuleIds(repository),
      ...designUnitDefects,
      ...cardDefects,
    ],
    localFindings: [
      ...findings.localFindings,
      ...local.cardDefects,
      ...local.designUnitDefects,
      ...local.sessionHoldDefects,
    ],
    success: 'the rule library, its index and its mirrors are in parity',
    summary: count => `\n${count} rule parity error(s). Bring the trees back in step.`,
  });
};
