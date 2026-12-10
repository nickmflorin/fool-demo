import { join } from 'node:path';

import type { RuleScopeEntry } from '@tooling/eslint/agents/rule-scope';
import { scopeOf } from '@tooling/eslint/agents/rule-scope';
import { loadWorkspaceLintConfigs } from '@tooling/eslint/dev/configs';
import {
  collectRuleMeta,
  enabledRules,
  hasFixer,
  requiresProgram,
} from '@tooling/eslint/dev/rule-meta';
import type { IRepository } from '@tooling/monorepo/model';

/**
 * Defines one rule as the page lists it.
 */
export interface ScopedRule {
  readonly hasFixer: boolean;
  readonly id: string;
  readonly requiresProgram: boolean;
  readonly scope: RuleScopeEntry;
  readonly workspaces: readonly string[];
}

/**
 * Collects every rule some workspace enables, with the workspaces that enable it and the scope the
 * catalog gives it.
 *
 * @param {IRepository} repository The repository to read from.
 *
 * @returns {Promise<ScopedRule[]>} The rules, sorted by id.
 */
export const scopedRules = async (repository: IRepository): Promise<ScopedRule[]> => {
  const byId = new Map<string, { meta: unknown; workspaces: string[] }>();
  for (const { config, workspace } of await loadWorkspaceLintConfigs(repository)) {
    const metaById = collectRuleMeta(config);
    for (const ruleId of enabledRules(config, join(repository.root, workspace))) {
      const known = byId.get(ruleId) ?? { meta: metaById.get(ruleId), workspaces: [] };
      byId.set(ruleId, { ...known, workspaces: [...known.workspaces, workspace] });
    }
  }
  return [...byId]
    .map(([id, { meta, workspaces }]) => ({
      hasFixer: hasFixer(meta),
      id,
      requiresProgram: requiresProgram(meta),
      scope: scopeOf(id, meta),
      workspaces,
    }))
    .sort((left, right) => left.id.localeCompare(right.id));
};
