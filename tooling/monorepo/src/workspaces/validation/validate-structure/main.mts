import { stdout } from '@larder/node-lib/output/stdout';

import type { IRepository } from '../../../model/index.mts';

import { Repository } from '../../../model/index.mts';
import { checkModuleShape } from '../../module-shape.mts';

import {
  checkDependents,
  checkDependentsGraph,
  checkNestedWorkspaces,
  checkRefusedDependents,
} from './dependents.mts';
import { checkAgentIds, checkSkillIds, checkWorkspaceIds } from './ids.mts';
import {
  checkFormatConfig,
  checkNoWatch,
  checkProducingTask,
  checkRootFiles,
  checkSourceRoot,
} from './layout.mts';
import {
  checkCombinedCompileTask,
  checkDelivery,
  checkExplicitExports,
  checkExports,
  checkFields,
  checkNamedScriptCalls,
  checkScope,
  checkScripts,
  checkTargetDepth,
} from './manifest.mts';
import { checkTsconfig } from './tsconfig.mts';

/**
 * Checks every declared workspace against the structure rules.
 *
 * @param {IRepository} repository The repository to check.
 *
 * @returns {{ errors: string[] }} What each workspace fails, in declaration order.
 */
export const validate = (repository: IRepository): { errors: string[] } => ({
  errors: [
    ...repository.workspaces.flatMap(workspace => [
      ...checkRootFiles(workspace),
      ...checkFormatConfig(workspace),
      ...checkSourceRoot(workspace),
      ...checkTsconfig(workspace),
      ...checkFields(workspace),
      ...checkScripts(workspace),
      ...checkProducingTask(workspace),
      ...checkDelivery(workspace),
      ...checkNoWatch(workspace),
      ...checkCombinedCompileTask(workspace),
      ...checkExports(workspace),
      ...checkExplicitExports(workspace),
      ...checkTargetDepth(workspace),
      ...checkScope(workspace),
      ...checkDependents(workspace),
      ...checkRefusedDependents(workspace),
      ...checkModuleShape(workspace),
    ]),
    ...checkDependentsGraph(repository.workspaces),
    ...checkNestedWorkspaces(repository.workspaces),
    ...checkNamedScriptCalls(repository),
  ],
});

/* istanbul ignore next -- the process shell: it reads the real repository or process and
   reports a verdict the process exits with, and the verdict itself is what the exports above
   decide, covered directly. Remove this when the shell grows logic of its own. */
/**
 * Prints the structure verdict for the repository.
 *
 * @returns {number} The exit status: 1 where any workspace fails a requirement, otherwise 0.
 */
export const main = (): number => {
  const errors = [
    ...validate(Repository.current()).errors,
    ...checkWorkspaceIds(Repository.current()),
    ...checkSkillIds(Repository.current()),
    ...checkAgentIds(Repository.current()),
  ];
  if (errors.length > 0) {
    stdout.errors(errors, { icon: '✖' });
    stdout.error(
      `${errors.length} workspace structure error(s). The rules are ` +
        `docs/wiki/practices/monorepo/structure/.`,
      { icon: false },
    );
    return 1;
  }
  stdout.success('every workspace carries what the structure rules state');
  return 0;
};
