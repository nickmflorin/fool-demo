import { loadWorkspaceLintConfigs } from '@tooling/eslint/dev/configs';
import { enabledRules } from '@tooling/eslint/dev/rule-meta';
import { Repository } from '@tooling/monorepo/model';

/**
 * Defines the checkers a rule's `enforced-by` entries are verified against.
 */
export interface Enforcers {
  /**
   * The ids of the ESLint rules some workspace's configuration enables for at least one file.
   */
  readonly lintRules: ReadonlySet<string>;
  /**
   * The names of the scripts the root manifest or a workspace's manifest declares.
   */
  readonly scripts: ReadonlySet<string>;
}

/**
 * Loads the checkers an `enforced-by` entry may name: every ESLint rule some configuration enables,
 * and every script some manifest declares.
 *
 * @param {string} root The checkout root.
 *
 * @returns {Promise<Enforcers>} The enabled rule ids and the script names.
 */
export const loadEnforcers = async (root: string): Promise<Enforcers> => ({
  lintRules: new Set(
    (await loadWorkspaceLintConfigs(Repository.at(root))).flatMap(({ config }) => [
      ...enabledRules(config),
    ]),
  ),
  scripts: Repository.at(root).allScriptNames,
});
