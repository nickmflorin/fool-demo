import type { IRepository, IWorkspace } from '../../../model/index.mts';

import {
  CombinedCompileTask,
  CompileTasks,
  FolderGroupTargetDepth,
  isFolderGroup,
  SharedWorkspaceScript,
  SharedWorkspaceScriptCommands,
  SharedWorkspaceScripts,
  WorkspaceDepth,
} from '../../../config/monorepo.mts';
import { InternalScopes } from '../../../config/scopes.mts';

/**
 * Defines the test tiers a workspace with a suite declares.
 *
 * The test tiers sit apart from {@link SharedWorkspaceScripts} because a harness runs Playwright
 * against the running apps and has no hermetic suite to answer them with.
 */
const SuiteScripts = ['test', 'test:cov'];

/**
 * Defines the shared scripts a workspace declares with a command of its own, by workspace path.
 *
 * Yarn links no workspace as its own dependency, so `@tooling/prettier` cannot run the Prettier
 * bins it publishes by name, and runs their files instead.
 */
const OwnCommandScripts: Partial<Record<string, ReadonlySet<string>>> = {
  'tooling/prettier': new Set([
    SharedWorkspaceScript.Prettier,
    SharedWorkspaceScript.PrettierCached,
    SharedWorkspaceScript.PrettierCachedChanged,
    SharedWorkspaceScript.PrettierChanged,
    SharedWorkspaceScript.PrettierFormat,
    SharedWorkspaceScript.PrettierFormatCached,
    SharedWorkspaceScript.PrettierFormatCachedChanged,
    SharedWorkspaceScript.PrettierFormatChanged,
  ]),
};

const RequiredFields = [
  'description',
  'devDependencies',
  'name',
  'private',
  'scripts',
  'workspace',
];

/**
 * Defines the workspaces whose packager reads a publishing field, with the fields it reads.
 *
 * Each entry names a tool that fails without the field rather than defaulting, established by
 * reading the tool.
 */
const PackagerFields: Partial<Record<string, readonly string[]>> = {};

type DeliveringWorkspace = Pick<
  IWorkspace,
  'definition' | 'delivery' | 'isCompiled' | 'name' | 'scripts'
>;

export const checkFields = (
  workspace: Pick<IWorkspace, 'name' | 'packageJson' | 'path'>,
): string[] => {
  const declared = new Set(workspace.packageJson.fieldNames);
  const missing = RequiredFields.filter(field => !declared.has(field));
  const publishing = workspace.packageJson.publishingFields(
    new Set(PackagerFields[workspace.path] ?? []),
  );
  return [
    ...(missing.length === 0 ? [] : [`${workspace.name}: declares no ${missing.join(', ')}`]),
    ...(publishing.length === 0
      ? []
      : [
          `${workspace.name}: declares ${publishing.join(', ')}, which describes a published ` +
            `package — every workspace here is private`,
        ]),
  ];
};

/**
 * Checks that a package's scripts carry out the delivery model its manifest declares.
 *
 * The declaration is what `yarn constraints` validates against the sub-type, and this check holds
 * the scripts to it, so a package cannot declare one model and behave as the other.
 *
 * @param {DeliveringWorkspace} workspace The workspace whose manifest is read.
 *
 * @returns {string[]} The errors, or nothing where the scripts match the declaration.
 */
export const checkDelivery = (workspace: DeliveringWorkspace): string[] => {
  if (
    workspace.definition === null ||
    workspace.definition.deliveryModels.length < 2 ||
    workspace.delivery === null
  ) {
    return [];
  }
  if (!workspace.isCompiled) {
    return workspace.scripts.producingTasks.length === 0
      ? []
      : [
          `${workspace.name}: declares itself just-in-time, and declares ` +
            `${workspace.scripts.producingTasks.join(', ')}, which emits`,
        ];
  }
  if (workspace.scripts.producingTasks.length === 0) {
    return [`${workspace.name}: declares itself compiled, and declares no compile to emit with`];
  }
  return workspace.scripts.missingCompileTasks.length === 0
    ? []
    : [
        `${workspace.name}: a compiled package emits ES modules and CommonJS, and declares no ` +
          `${workspace.scripts.missingCompileTasks.join(', ')}`,
      ];
};

/**
 * Checks that a package's combined emit task still says what its two halves say.
 *
 * Nothing runs `compile:cjs` or `compile:esm` directly: `compile` chains them and the combined task
 * reaches the same output in one compiler process. The two spellings therefore drift with nothing
 * failing, and the only symptom is a `dist/` built from whichever one the caller happened to run.
 */
export const checkCombinedCompileTask = (
  workspace: Pick<IWorkspace, 'name' | 'scripts'>,
): string[] => {
  if (workspace.scripts.compileTasks.length < CompileTasks.length) {
    return [];
  }
  const declared = workspace.scripts.commandOf(CombinedCompileTask);
  if (declared === null) {
    return [`${workspace.name}: declares both emit halves and no ${CombinedCompileTask}`];
  }
  const expected = workspace.scripts.combinedCompileCommand;
  if (expected === null) {
    return [
      `${workspace.name}: an emit half does not open on \`tsc -b\`, so ${CombinedCompileTask} ` +
        `cannot be checked against the halves`,
    ];
  }
  return declared === expected
    ? []
    : [
        `${workspace.name}: ${CombinedCompileTask} is the two emit halves under one \`tsc -b\`, ` +
          `which is:\n    ${expected}`,
      ];
};

/**
 * Lists the `exports` entries of a workspace that carry a wildcard, in a key or in a target.
 *
 * @param {Pick<IWorkspace, 'exports' | 'name'>} workspace
 *   The workspace whose `exports` map is read.
 *
 * @returns {string[]} One error per entry naming a `*`, or nothing where every entry is explicit.
 */
export const checkExplicitExports = (workspace: Pick<IWorkspace, 'exports' | 'name'>): string[] =>
  workspace.exports.wildcards.length === 0
    ? []
    : [
        `${workspace.name}: exports carries ${workspace.exports.wildcards.join(', ')}, and no ` +
          'key or target of an exports map carries a wildcard; each key names one public entry',
      ];

export const checkExports = (
  workspace: Pick<IWorkspace, 'classification' | 'exports' | 'exportsRoot' | 'name'>,
): string[] => {
  if (workspace.exportsRoot === null) {
    return [];
  }
  const wrong = workspace.exports.targetsOutside(workspace.exportsRoot);
  return wrong.length === 0
    ? []
    : [
        `${workspace.name}: a ${workspace.classification} exports from ${workspace.exportsRoot}, ` +
          `and ${wrong.join(', ')} does not`,
      ];
};

export const checkScripts = (
  workspace: Pick<IWorkspace, 'name' | 'path' | 'runsSuite' | 'scripts'>,
): string[] => {
  const missing = workspace.scripts.missing(
    workspace.runsSuite ? [...SharedWorkspaceScripts, ...SuiteScripts] : SharedWorkspaceScripts,
  );
  const commands = Object.fromEntries(
    Object.entries(SharedWorkspaceScriptCommands).filter(
      ([script]) => OwnCommandScripts[workspace.path]?.has(script) !== true,
    ),
  );
  return [
    ...(missing.length === 0 ? [] : [`${workspace.name}: declares no ${missing.join(', ')}`]),
    ...workspace.scripts
      .drifted(commands)
      .map(
        script =>
          `${workspace.name}: ${script} is the same command in every workspace, which is:\n    ` +
          `${commands[script]}`,
      ),
  ];
};

/**
 * Checks that every scope a workspace's name and target name carry is a declared internal scope.
 *
 * The import order and `yarn constraints` both read {@link InternalScopes}. A scope missing from it
 * sorts the workspace's imports among the third-party packages and checks its dependents against
 * the catalog, and neither reports anything, so a new scope is refused here until it is declared.
 *
 * @param {Pick<IWorkspace, 'name' | 'scope' | 'targetScope'>} workspace
 *   The workspace whose names are read.
 *
 * @returns {string[]} The error, or nothing where every scope is declared.
 */
export const checkScope = (
  workspace: Pick<IWorkspace, 'name' | 'scope' | 'targetScope'>,
): string[] => {
  const undeclared = [workspace.scope, workspace.targetScope].filter(
    (scope): scope is string =>
      typeof scope === 'string' && !InternalScopes.some(declared => declared === scope),
  );
  return undeclared.length === 0
    ? []
    : [
        `${workspace.name}: carries the scope ${[...new Set(undeclared)].join(', ')}, which ` +
          `InternalScopes in @tooling/monorepo/config/workspaces does not declare`,
      ];
};

/**
 * Checks that a workspace's target sits directly inside its folder group.
 *
 * The `yarn constraints` check already holds the target to the group its sub-type names; what it
 * does not check is the depth beneath that group, which is what the globs in {@link WorkspaceGlobs}
 * depend on.
 *
 * @param {Pick<IWorkspace, 'name' | 'target'>} workspace The workspace whose target is measured.
 *
 * @returns {string[]} The error, or nothing where the target is directly inside its group.
 */
export const checkTargetDepth = (workspace: Pick<IWorkspace, 'name' | 'target'>): string[] => {
  if (workspace.target === null) {
    return [];
  }
  const segments = workspace.target.path.split('/');
  // <--- DEMO ONLY ---> demo: a root-level group's workspace is one segment deep
  const [group = ''] = segments;
  const depth = isFolderGroup(group) ? FolderGroupTargetDepth[group] : WorkspaceDepth;
  return segments.length === depth
    ? []
    : [
        `${workspace.name}: the target ${workspace.target.path} is ${segments.length} segments ` +
          'deep, and a folder group holds its workspaces directly — every target is ' +
          '<group>/<workspace>',
      ];
};

/**
 * Checks that a workspace runs another manifest's script by naming the workspace that declares it.
 *
 * Yarn runs a colon-named script the calling workspace does not declare only while exactly one
 * manifest in the project, the root's included, declares it, so a bare call breaks the day a second
 * manifest declares the name.
 *
 * @see docs/wiki/practices/monorepo/structure/scripts.md
 *
 * @param {Pick<IRepository, 'scriptOwners' | 'workspaces'>} repository
 *   The checkout, whose root manifest and every declared workspace count among the owners.
 *
 * @returns {string[]} One error per bare call to a script the caller does not declare.
 */
export const checkNamedScriptCalls = (
  repository: Pick<IRepository, 'scriptOwners' | 'workspaces'>,
): string[] => {
  const remedy = (script: string): string => {
    const owners = repository
      .scriptOwners(script)
      .flatMap(owner => (owner.name === null ? [] : [owner.name]));
    return owners.length === 0
      ? 'which no manifest declares'
      : `which it does not declare; run it as ${owners
          .map(owner => `\`yarn workspace ${owner} ${script}\``)
          .join(' or ')}`;
  };
  return repository.workspaces.flatMap(workspace =>
    workspace.scripts.colonScriptCalls.map(
      call =>
        `${workspace.name}: ${call.caller} runs \`yarn ${call.script}\`, ${remedy(call.script)}`,
    ),
  );
};
