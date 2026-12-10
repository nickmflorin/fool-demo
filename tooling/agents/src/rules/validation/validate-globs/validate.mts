import { Paths } from '@tooling/monorepo/config/paths';
import { PathToken, PathTokenExpansions, RuleCorpus } from '@tooling/monorepo/config/rules';
import {
  FolderGroup,
  ReactRouterFramework,
  WorkspaceId,
  WorkspaceSubtype,
  WorkspaceType,
} from '@tooling/monorepo/config/workspaces';
import type { IRepository, IWorkspace } from '@tooling/monorepo/model';
import { libraryEntries, RepoPath } from '@tooling/monorepo/model';

const StructurePrefix = 'monorepo/structure/';

const NestPrefix = 'code-quality/nestjs/';

const NestFramework = '@nestjs/core';

const ApiContractPackage = '@larder/api-contract';

const ApiContractVocabularyStem = 'workspaces/packages/api-contract/error-codes-and-reasons';

const TypeOfGroup = new Map<string, WorkspaceType>([
  [FolderGroup.Apps, WorkspaceType.App],
  [FolderGroup.Packages, WorkspaceType.Package],
]);

const ModulesRuleStructure = 'packages/tooling/modules';

const ModuleLayoutWorkspaces: ReadonlySet<string> = new Set([
  'tooling/agents',
  'tooling/docs',
  'tooling/github',
  'tooling/monorepo',
]);

/**
 * Decides which workspaces a rule binds, by the module it sits in or by its stem.
 *
 * @param {string} stem The rule's stem, relative to the library root.
 * @param {IRepository} repository The repository whose workspaces the rule may bind.
 *
 * @returns {{ basis: string, expected: IWorkspace[] } | null}
 *   What the rule binds, or null where the rule is not one this checks.
 */
export const expectationFor = (
  stem: string,
  repository: IRepository,
): null | { basis: string; expected: readonly IWorkspace[] } => {
  if (stem.startsWith(NestPrefix)) {
    return {
      basis: `every workspace declaring ${NestFramework}`,
      expected: repository.workspacesInstalling(NestFramework),
    };
  }

  if (stem === ApiContractVocabularyStem) {
    return {
      basis: `${ApiContractPackage} and every workspace declaring it`,
      expected: repository.workspaces.filter(
        workspace =>
          workspace.name === ApiContractPackage ||
          workspace.dependencies.installs(ApiContractPackage),
      ),
    };
  }

  if (!stem.startsWith(StructurePrefix)) {
    return null;
  }
  const withinStructure = stem.slice(StructurePrefix.length);
  const segments = withinStructure.split('/');

  if (segments[0] === 'ui-workspaces') {
    return {
      basis: 'every workspace that renders: the ui and frontend sub-types',
      expected: repository.workspaces.filter(
        workspace => workspace.rendersUi && !workspace.isFrameworkDictated,
      ),
    };
  }

  if (withinStructure === ModulesRuleStructure) {
    return {
      basis: 'the four tooling workspaces laid out by module',
      expected: repository.workspaces.filter(workspace =>
        ModuleLayoutWorkspaces.has(workspace.path),
      ),
    };
  }

  if (withinStructure === 'apps/frontend/react-router') {
    return {
      basis: `every workspace declaring ${ReactRouterFramework}`,
      expected: repository.workspacesInstalling(ReactRouterFramework),
    };
  }

  if (segments.length < 3) {
    return null;
  }
  const type = TypeOfGroup.get(String(segments[0]));
  if (type === undefined) {
    return null;
  }
  return {
    basis: `every ${type}/${String(segments[1])} workspace`,
    expected: repository.workspaces.filter(
      workspace =>
        workspace.type === type &&
        workspace.subtype === segments[1] &&
        !workspace.isFrameworkDictated,
    ),
  };
};

const GlobMetacharacters = /[!*?[{]/;

const globReaches = (glob: string, workspace: IWorkspace): boolean => {
  if (workspace.contains(glob)) {
    return true;
  }
  if (!glob.endsWith('/**')) {
    return false;
  }
  const directory = glob.slice(0, -'**'.length);
  return !GlobMetacharacters.test(directory) && `${workspace.path}/`.startsWith(directory);
};

/**
 * Collects the workspaces a set of globs reaches: those a glob falls inside, and those under a
 * literal directory a `/**` glob covers.
 *
 * @param {readonly string[]} globs The rule's globs.
 * @param {IRepository} repository The repository whose workspaces the globs may reach.
 *
 * @returns {Set<string>} The paths of the workspaces reached.
 */
export const reachedBy = (globs: readonly string[], repository: IRepository): Set<string> =>
  new Set(
    repository.workspaces
      .filter(workspace => globs.some(glob => globReaches(glob, workspace)))
      .map(workspace => workspace.path),
  );

/**
 * Lists what each rule of a corpus binds wrongly: a workspace its basis names that its globs miss,
 * and a workspace its globs reach that its basis does not name.
 *
 * The library keeps rules for workspace kinds the repository does not hold yet, such as a NestJS
 * service, so a rule whose basis names no workspace is not compared.
 */
export const bindingErrorsOf = (repository: IRepository, corpus: RuleCorpus): string[] => {
  const errors: string[] = [];
  for (const entry of libraryEntries(repository.root, { corpora: [corpus] })) {
    if (entry.isAlwaysOn) {
      continue;
    }
    const expectation = expectationFor(entry.stem, repository);
    if (expectation === null || expectation.expected.length === 0) {
      continue;
    }

    const reached = reachedBy(entry.scopedGlobs, repository);
    const expected = new Set(expectation.expected.map(workspace => workspace.path));
    const missing = [...expected].filter(path => !reached.has(path));
    const extra = [...reached].filter(path => !expected.has(path));

    if (missing.length > 0) {
      errors.push(
        `${entry.stem}: binds ${expectation.basis}, and its globs reach none of ` +
          `${missing.join(', ')}`,
      );
    }
    if (extra.length > 0) {
      errors.push(
        `${entry.stem}: binds ${expectation.basis}, and its globs also reach ${extra.join(', ')}`,
      );
    }
  }
  return errors;
};

const ReactPackage = 'react';

const NonWorkspaceReactMembers: ReadonlySet<string> = new Set(['packages/cms']);

const PathTokensFile = Paths.workspaces[WorkspaceId.ToolingMonorepo]['path-tokens'].path;

/**
 * Decides whether any workspace sits at or under a path token's member. A member that holds none
 * is where a workspace kind the repository does not hold yet will sit, and is never drift.
 */
const holdsWorkspace = (repository: IRepository, member: string): boolean =>
  repository.workspaces.some(workspace => RepoPath.of(member).contains(workspace.path));

const reactWorkspaceDriftErrors = (repository: IRepository): string[] => {
  const members: readonly string[] = PathTokenExpansions[PathToken.ReactWorkspace];
  const declaring = repository.workspacesInstalling(ReactPackage);
  return [
    ...declaring.flatMap(workspace =>
      members.some(member => RepoPath.of(member).contains(workspace.path))
        ? []
        : [
            `<${PathToken.ReactWorkspace}>: ${workspace.path} declares ${ReactPackage} and sits ` +
              `under no member of the token — add it to the token in ${PathTokensFile}`,
          ],
    ),
    ...members.flatMap(member =>
      NonWorkspaceReactMembers.has(member) ||
      !holdsWorkspace(repository, member) ||
      declaring.some(workspace => RepoPath.of(member).contains(workspace.path))
        ? []
        : [
            `<${PathToken.ReactWorkspace}>: lists ${member}, and no manifest at or under it ` +
              `declares ${ReactPackage} — remove it from the token in ${PathTokensFile}`,
          ],
    ),
  ];
};

interface PathTokenBasis {
  readonly basis: string;
  readonly paths: readonly string[];
  readonly token: PathToken;
}

const pathTokenListDriftErrors = (
  repository: IRepository,
  { basis, paths, token }: PathTokenBasis,
): string[] => {
  const members: readonly string[] = PathTokenExpansions[token];
  const listed = new Set(members);
  const expected = new Set(paths);
  return [
    ...paths.flatMap(path =>
      listed.has(path)
        ? []
        : [
            `<${token}>: lists ${basis}, and does not list ${path} — add it to the token in ` +
              PathTokensFile,
          ],
    ),
    ...members.flatMap(member =>
      expected.has(member) || !holdsWorkspace(repository, member)
        ? []
        : [
            `<${token}>: lists ${basis}, and also lists ${member} — remove it from the token in ` +
              PathTokensFile,
          ],
    ),
  ];
};

const uiWorkspaceDriftErrors = (repository: IRepository): string[] => {
  const members: readonly string[] = PathTokenExpansions[PathToken.UiWorkspace];
  const uiWorkspaces = repository.workspaces.filter(workspace => workspace.isUi);
  return [
    ...uiWorkspaces.flatMap(workspace =>
      members.some(member => RepoPath.of(member).contains(workspace.path))
        ? []
        : [
            `<${PathToken.UiWorkspace}>: ${workspace.path} declares the ui sub-type and sits ` +
              `under no member of the token — add it to the token in ${PathTokensFile}`,
          ],
    ),
    ...members.flatMap(member =>
      !holdsWorkspace(repository, member) ||
      uiWorkspaces.some(workspace => RepoPath.of(member).contains(workspace.path))
        ? []
        : [
            `<${PathToken.UiWorkspace}>: lists ${member}, and no ui workspace sits at or under ` +
              `it — remove it from the token in ${PathTokensFile}`,
          ],
    ),
  ];
};

const pathTokenDriftErrors = (repository: IRepository): string[] => [
  ...reactWorkspaceDriftErrors(repository),
  ...uiWorkspaceDriftErrors(repository),
  ...pathTokenListDriftErrors(repository, {
    basis: 'every frontend',
    paths: repository.workspaces.flatMap(workspace =>
      workspace.subtype === WorkspaceSubtype.Frontend ? [workspace.path] : [],
    ),
    token: PathToken.FrontendWorkspace,
  }),
  ...pathTokenListDriftErrors(repository, {
    basis: `every frontend declaring ${ReactRouterFramework}`,
    paths: repository
      .workspacesInstalling(ReactRouterFramework)
      .flatMap(workspace =>
        workspace.subtype === WorkspaceSubtype.Frontend ? [workspace.path] : [],
      ),
    token: PathToken.ReactRouterApp,
  }),
  ...pathTokenListDriftErrors(repository, {
    basis: 'every service',
    paths: repository.workspaces.flatMap(workspace =>
      workspace.subtype === WorkspaceSubtype.Service ? [workspace.path] : [],
    ),
    token: PathToken.ServiceWorkspace,
  }),
  ...pathTokenListDriftErrors(repository, {
    basis: 'every tooling package',
    paths: repository.workspaces.flatMap(workspace =>
      workspace.isToolingPackage ? [workspace.path] : [],
    ),
    token: PathToken.ToolingWorkspace,
  }),
];

/**
 * Checks every rule whose binding derives from the manifests against the workspaces its basis
 * names, and every path token whose members the manifests decide against those manifests.
 *
 * @param {IRepository} repository The repository to check.
 *
 * @returns {{ errors: string[], localFindings: string[] }}
 *   What each committed rule binds wrongly in library order, then each path token's drift, and what
 *   each local rule binds wrongly in library order.
 */
export const validate = (
  repository: IRepository,
): { errors: string[]; localFindings: string[] } => ({
  errors: [
    ...bindingErrorsOf(repository, RuleCorpus.Committed),
    ...pathTokenDriftErrors(repository),
  ],
  localFindings: bindingErrorsOf(repository, RuleCorpus.Local),
});
