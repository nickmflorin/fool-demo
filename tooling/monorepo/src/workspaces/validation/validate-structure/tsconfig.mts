import { relative } from 'node:path';

import type { ITsconfig, IWorkspace } from '../../../model/index.mts';

import { TsconfigFile } from '../../../config/monorepo.mts';

const SharedConfigPrefix = '@tooling/tsconfig/';

type ConfiguredWorkspace = Pick<
  IWorkspace,
  'directory' | 'hasOwnTsconfig' | 'name' | 'tsconfig' | 'tsconfigs'
>;

interface BaseIssueContext {
  readonly siblings: ReadonlySet<string>;
  readonly workspace: Pick<IWorkspace, 'directory' | 'name'>;
}

const baseIssuesOf = (tsconfig: ITsconfig, { siblings, workspace }: BaseIssueContext): string[] => {
  const name = relative(workspace.directory, tsconfig.path);
  if (tsconfig.extendsDeclaration.length === 0) {
    return [`${workspace.name}: ${name} extends no shared base`];
  }
  const admissible =
    tsconfig.extendsResolved &&
    tsconfig.extendsEntries.every(
      (entry, index) =>
        entry.startsWith(SharedConfigPrefix) || siblings.has(tsconfig.extendsTargets[index].path),
    );
  return admissible
    ? []
    : [
        `${workspace.name}: ${name} extends ` +
          `${tsconfig.extendsDeclaration.map(String).join(',')}, not a shared base`,
      ];
};

export const checkTsconfig = (workspace: ConfiguredWorkspace): string[] => {
  if (!workspace.hasOwnTsconfig) {
    return [];
  }
  if (workspace.tsconfig === null) {
    return [`${workspace.name}: declares no ${TsconfigFile}`];
  }
  const siblings = new Set(workspace.tsconfigs.map(tsconfig => tsconfig.path));
  const issues = workspace.tsconfigs.flatMap(tsconfig =>
    baseIssuesOf(tsconfig, { siblings, workspace }),
  );
  return workspace.tsconfig.noEmit === true
    ? issues
    : [
        ...issues,
        `${workspace.name}: ${TsconfigFile} emits, and the compile surface every check reads ` +
          'never does; the emit belongs in a separate config extending an emit base',
      ];
};
