import type { IWorkspace } from '../../../model/index.mts';

import { CanonicalFormatConfig, FormatConfigFile } from '../../../config/monorepo.mts';

const RequiredRootFiles = ['README.md', FormatConfigFile, 'eslint.config.mjs'];

export const checkRootFiles = (workspace: Pick<IWorkspace, 'holds' | 'name'>): string[] => {
  const missing = RequiredRootFiles.filter(file => !workspace.holds(file));
  return missing.length === 0
    ? []
    : [`${workspace.name}: carries no ${missing.join(', ')} at its root`];
};

export const checkFormatConfig = (workspace: Pick<IWorkspace, 'file' | 'name'>): string[] => {
  const text = workspace.file(FormatConfigFile);
  return text === null || text === CanonicalFormatConfig
    ? []
    : [
        `${workspace.name}: ${FormatConfigFile} differs from the canonical file ` +
          'docs/wiki/practices/monorepo/guardrails/eslint.md states',
      ];
};

export const checkSourceRoot = (
  workspace: Pick<IWorkspace, 'classification' | 'holds' | 'name' | 'sourceRoot'>,
): string[] =>
  workspace.sourceRoot === null || workspace.holds(workspace.sourceRoot)
    ? []
    : [
        `${workspace.name}: a ${workspace.classification} roots its sources at ` +
          `${workspace.sourceRoot}/, which is absent`,
      ];

export const checkProducingTask = (
  workspace: Pick<IWorkspace, 'classification' | 'definition' | 'name' | 'scripts'>,
): string[] => {
  const allowed = workspace.definition?.producingTasks;
  if (allowed === undefined) {
    return [];
  }
  const refused = workspace.scripts.producingTasks.filter(script => !allowed.includes(script));
  return refused.length === 0
    ? []
    : [
        `${workspace.name}: a ${workspace.classification} declares ${refused.join(', ')}, and ` +
          `may declare ${allowed.length === 0 ? 'no producing task at all' : allowed.join(' or ')}`,
      ];
};

/**
 * Checks that a compiled package declares no script that watches its sources.
 *
 * An app's development loop never rebuilds a compiled package: after an edit the developer
 * recompiles it. A `dev` script or a watching emitter on a compiled package is what an app's `dev`
 * would otherwise start, so neither is declared.
 *
 * @see docs/wiki/practices/monorepo/structure/packages/contract.md
 *
 * @param {Pick<IWorkspace, 'isCompiled' | 'name' | 'scripts'>} workspace
 *   The workspace whose scripts are read.
 *
 * @returns {string[]} One error per watching script, or nothing where the package declares none.
 */
export const checkNoWatch = (
  workspace: Pick<IWorkspace, 'isCompiled' | 'name' | 'scripts'>,
): string[] =>
  workspace.isCompiled
    ? workspace.scripts.watchers.map(
        script =>
          `${workspace.name}: a compiled package is never watched, and declares ${script}; the ` +
          `developer recompiles it after an edit`,
      )
    : [];
