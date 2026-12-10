import type {
  FileNotFoundError,
  InvalidFileError,
  Result,
  UnreadableFileError,
} from '@tooling/lib/errors';
import type { RunCommand } from '@tooling/lib/processes';

import type { ILibraryCompilation } from './compilation/index.mts';
import type { RuleId } from '../../config/generated/rule-ids.mts';
import type { RuleCorpus } from '../../config/rules.mts';
import type { WorkspaceId } from '../../config/workspaces.mts';
import type { DuplicateWorkspaceKeyError, WorkspaceGlobError } from '../../errors/index.mts';
import type { JsonFileModelError } from '../base/index.mts';
import type { CheckSettingsLoadOptions, ICheckSettings } from '../checks/types.mts';
import type { IAgentDefinition, IClaudeSettings, ISkill } from '../claude/index.mts';
import type { FileChangeData, IBranchChange } from '../diff/types.mts';
import type {
  FlowRegionSubjects,
  IFlowRegions,
} from '../documentation/diagrams/flow-regions/types.mts';
import type {
  IWorkflowDrawing,
  WorkflowClaims,
} from '../documentation/diagrams/workflow-drawing/types.mts';
import type {
  LoadedReviewPresets,
  ReviewConfigRequest,
} from '../github/reviews/classifications/index.mts';
import type { DeprecatedDeclarations } from '../jsdoc/deprecated-declarations.mts';
import type { ILintReport, LintResultData } from '../lint/types.mts';
import type { CheckWaivers } from '../local-verifying/index.mts';
import type {
  ExternalReferenceMatcher,
  IExternalReferences,
} from '../markdown/external-references/types.mts';
import type { ISectionStructurePages } from '../markdown/section-structure/types.mts';
import type { IRootPackageJson } from '../package-json/index.mts';
import type { IRepoPath } from '../path/types.mts';
import type { IPrWorkflowSettings, PrWorkflowSettingsLoadOptions } from '../pr-workflow/types.mts';
import type { RigidityScreen } from '../rules/rigidity/index.mts';
import type {
  RuleDiffBackground,
  RuleDiffBackgroundProcess,
  RuleDiffDismissals,
  RuleDiffModelCaller,
  RuleDiffPass,
  RuleDiffPassProcess,
  RuleDiffRunRecords,
  RuleDiffVerdicts,
  RuleDiffVerdictsProcess,
} from '../rules/rule-diff/index.mts';
import type { RuleViolationCounter } from '../rules/rule-violations/index.mts';
import type { IReviewFocusReach } from '../rules/selection/reviewing/types.mts';
import type { CommittedRule, IRuleLibrary, LocalRule, LocalRuleId, Rule } from '../rules/types.mts';
import type { CiPullRequestTriggers } from '../workflow/index.mts';
import type { IWorkspace } from '../workspace/types.mts';

/**
 * Defines the three ways a declared workspace is looked up: by its identifier, by its package name,
 * or by a path its directory holds.
 *
 * The path is a directory, a file inside one or a manifest, absolute or relative to the root or the
 * working directory.
 */
export type WorkspaceQuery =
  | { readonly id: WorkspaceId; readonly name?: never; readonly path?: never }
  | { readonly id?: never; readonly name: string; readonly path?: never }
  | { readonly id?: never; readonly name?: never; readonly path: string };

/**
 * Defines the failures a tolerant read of the repository admits: a root or workspace manifest that
 * is missing or does not parse, a glob in the declared workspaces, or two workspaces whose names
 * reduce to one key.
 */
export type RepositoryReadError =
  | DuplicateWorkspaceKeyError
  | FileNotFoundError
  | InvalidFileError
  | WorkspaceGlobError;

/**
 * Defines a workspace two or more other workspaces depend on.
 */
export interface SharedWorkspace {
  readonly dependents: readonly IWorkspace[];
  readonly workspace: IWorkspace;
}

/**
 * Defines which workspaces {@link IRepository.transitiveDependenciesOf} reaches and walks past.
 */
export interface DependencyWalkOptions {
  /**
   * Whether the walk reaches a dependency at all.
   *
   * @default () => true
   */
  readonly admits?: (dependency: IWorkspace) => boolean;
  /**
   * Whether the walk continues into the dependencies of a workspace it reached.
   *
   * @default () => true
   */
  readonly follows?: (dependency: IWorkspace) => boolean;
  /**
   * Whether the walk follows runtime dependencies alone, leaving out the development dependencies a
   * production build never compiles.
   *
   * @default false
   */
  readonly runtimeOnly?: boolean;
}

export interface ChangedFilesOptions {
  readonly deletions?: boolean;
  /**
   * The git pathspecs the listing is limited to, which also limit the files git's rename detection
   * pairs a changed file with.
   */
  readonly pathspecs?: readonly string[];
  readonly untracked?: boolean;
}

/**
 * Defines a changed file with the path it had at the base revision, which a moved file does not
 * share with its current path.
 */
export interface ChangedFile {
  /**
   * The repository-relative path at the base revision, equal to the current path where the file was
   * not moved.
   */
  readonly basePath: string;
  readonly path: string;
}

export interface RevisionPath {
  readonly path: string;
  readonly revision: string;
}

export interface ScriptProgram {
  readonly args: readonly string[];
  readonly entry: string;
}

/**
 * Defines what a repository is built over besides its root.
 */
export interface RepositoryOptions {
  /**
   * The working directory a relative path may be relative to.
   *
   * @default process.cwd()
   */
  readonly cwd?: string;
  /**
   * The function the repository runs git through, which a spec replaces.
   *
   * @default spawnCommandWith(process.env)
   */
  readonly run?: RunCommand;
}

/**
 * Defines a checkout, through which a consumer reaches the models of what it holds.
 *
 * The root and the working directory are injectable, so a spec builds a repository over a scratch
 * directory, and each read happens on the first member that needs it.
 */
export interface IRepository {
  /**
   * Reads the literal workspace paths the root manifest declares whose directory this checkout
   * lacks, in declaration order, a glob entry left out.
   */
  absentWorkspacePaths(): Result<readonly string[], RepositoryReadError>;
  /**
   * The literal workspace paths the root manifest declares whose directory this checkout lacks, in
   * declaration order, a glob entry left out rather than refused.
   *
   * A sparse checkout whose cone was set before a workspace existed is what leaves one absent, and
   * git reports such a tree as clean.
   */
  readonly absentWorkspaces: readonly string[];
  /**
   * Finds the agent definition `.claude/agents/<name>.md`, or null where this checkout lacks it.
   */
  agent(name: string): IAgentDefinition | null;
  /**
   * Every agent definition under `.claude/agents/`, in file-name order.
   */
  readonly agents: readonly IAgentDefinition[];
  /**
   * Every script name the root manifest and each workspace's manifest declare, each once.
   */
  readonly allScriptNames: ReadonlySet<string>;
  /**
   * Resolves the absolute path of the executable a package publishes under its own name, from the
   * copy the root resolves.
   *
   * @throws {UnresolvedModuleError} If the root resolves no copy of the package.
   * @throws {MissingBinaryError} If the package's manifest declares no binary under the name.
   */
  binaryOf(name: string): string;
  branchChange(base: string, files: readonly FileChangeData[]): IBranchChange;
  /**
   * Returns the absolute locations a path can name, in the order they are tried: itself where it is
   * absolute, otherwise relative to the root and then relative to the working directory.
   *
   * A path naming a manifest is reduced to the directory holding it.
   */
  candidatesOf(path: string): string[];
  /**
   * Returns the repository-relative paths that differ from a revision, with the untracked files
   * unless the options leave them out, each once and sorted.
   *
   * @throws {GitChangedFilesError} If git cannot list either set.
   */
  changedFiles(since: string, options?: ChangedFilesOptions): string[];
  /**
   * Returns the files that differ from a revision, each with the path it had at that revision, a
   * renamed or copied file detected as one rather than as a deletion and an addition.
   *
   * The untracked files are included unless the options leave them out, each with its own path as
   * its base path, and the result is sorted by current path.
   *
   * @throws {GitChangedFilesError} If git cannot list either set.
   */
  changedFilesWithBasePaths(since: string, options?: ChangedFilesOptions): readonly ChangedFile[];
  /**
   * Loads the check settings this checkout runs under, with a machine's own overrides applied where
   * the options locate them.
   *
   * @throws {Error} If the committed settings file is missing or does not load.
   */
  checkSettings(options: Omit<CheckSettingsLoadOptions, 'root'>): Promise<ICheckSettings>;
  /**
   * The waivers of the checks the local-verifying skill left unrun on judgment, kept under this
   * checkout's cache folder.
   */
  readonly checkWaivers: CheckWaivers;
  /**
   * The pull request trigger of this checkout's CI workflow, which decides the bases CI runs on.
   */
  readonly ciPullRequestTriggers: CiPullRequestTriggers;
  /**
   * The agent definitions under `.claude/agents/` on disk, every one machine's own left out.
   */
  readonly committedAgents: readonly IAgentDefinition[];
  readonly committedRules: readonly CommittedRule[];
  /**
   * The skills under `.claude/skills/` on disk, every one machine's own and every generated
   * card-bundle skill left out.
   */
  readonly committedSkills: readonly ISkill[];
  /**
   * Returns the compiled workspaces a workspace reaches through its runtime and development
   * dependencies, directly or through another workspace, in the order they are reached.
   *
   * @throws {UnknownWorkspaceError} If no declared workspace carries the name.
   */
  compiledDependenciesOf(name: string): readonly IWorkspace[];
  /**
   * Returns the declared workspaces that depend on a workspace through a `workspace:` range, at
   * runtime or while developing, in declaration order.
   */
  consumersOf(name: string): readonly IWorkspace[];
  /**
   * The working directory a relative path may be relative to.
   */
  readonly cwd: string;
  /**
   * Reads the package name the manifest of the workspace at a path, relative to the repository
   * root, declares.
   */
  declaredName(path: string): Result<string, RepositoryReadError>;
  /**
   * Reads the package name of every workspace the root manifest declares, its target name included,
   * which a workspace not yet renamed is named by before the rename lands, or the error that stops
   * any one of them being read, a glob entry among them.
   */
  declaredNames(): Result<readonly string[], RepositoryReadError>;
  /**
   * Reads the target the manifest of the workspace at a path, relative to the repository root,
   * declares, or null where it declares none.
   */
  declaredTarget(path: string): Result<IWorkspace['target'], RepositoryReadError>;
  /**
   * The literal workspace paths the root manifest declares, in declaration order, a glob entry left
   * out, or empty where the root manifest cannot be read.
   */
  readonly declaredWorkspacePaths: readonly string[];
  readonly deprecatedDeclarations: DeprecatedDeclarations;
  externalReferences(matcher: ExternalReferenceMatcher): IExternalReferences;
  /**
   * Returns the text a repository-relative file holds at a revision, or null where git cannot show
   * the path at that revision.
   */
  fileAtRevision(location: RevisionPath): null | string;
  /**
   * Returns the declared workspace a query names, or null where none does.
   *
   * A path query is read against the repository root before the working directory, because a
   * workspace script runs with its working directory inside that workspace, and a
   * repository-relative path joined to it would name a file inside the running workspace.
   */
  findWorkspace(query: WorkspaceQuery): IWorkspace | null;
  /**
   * Returns the regions the markdown pages claim for the flows and clusters a flow web declares,
   * with the findings about those claims.
   */
  flowRegions(subjects: FlowRegionSubjects): IFlowRegions;
  /**
   * Whether the generated workspace identifiers differ from the workspaces the root manifest lists,
   * by count or in any one workspace.
   */
  readonly isStale: boolean;
  readonly libraries: ILibraryCompilation;
  /**
   * Returns the rule library of one corpus in this checkout, which owns that corpus's card files.
   *
   * The library is supplied the checkout's tracked files and its committed agents, which its card
   * bundles are computed from.
   */
  library(corpus: RuleCorpus): IRuleLibrary;
  lintReport(results: readonly LintResultData[]): ILintReport;
  /**
   * Reads the literal workspace paths the root manifest declares, in declaration order, a glob
   * entry left out rather than refused.
   */
  literalWorkspacePaths(): Result<readonly string[], RepositoryReadError>;
  /**
   * Returns the ignored files under a directory that carry the `.local.` marker, relative to the
   * directory and sorted, a marked directory expanded into the files it holds.
   *
   * @throws {GitLocalFilesError} If git cannot list the directory's ignored files.
   */
  localFiles(directory: IRepoPath): string[];
  /**
   * The library rules in the local corpus, which carry the `.local.` marker.
   */
  readonly localRules: readonly LocalRule[];
  /**
   * Resolves the absolute path of a package's entry module, from the copy the root resolves.
   */
  moduleOf(name: string): string;
  readonly packageJson: IRootPackageJson;
  /**
   * Reads the declared workspaces whose directory exists, in declaration order, a glob entry left
   * out rather than refused.
   */
  presentWorkspaces(): Result<readonly IWorkspace[], RepositoryReadError>;
  /**
   * The declared workspaces outside the tooling sub-type, in declaration order.
   */
  readonly productWorkspaces: readonly IWorkspace[];
  prWorkflow(options: Omit<PrWorkflowSettingsLoadOptions, 'root'>): Promise<IPrWorkflowSettings>;
  readLintReport(path: string): Result<ILintReport, JsonFileModelError>;
  /**
   * Returns a path inside the repository, absolute or relative, in its canonical
   * repository-relative form.
   */
  relativeOf(path: string): string;
  /**
   * Returns the absolute path a repository path names in this checkout, from a path node or a
   * repository-relative string in any slash form.
   */
  resolve(path: Pick<IRepoPath, 'path'> | string): string;
  /**
   * Loads this checkout's committed review config, with the overrides of the local config the
   * request locates laid over it.
   *
   * A local config that is absent or fails to load leaves the committed config alone and is
   * reported among the warnings, apart from an absent default path, which raises none; only a
   * committed config that fails to load is returned as the error.
   */
  reviewConfig(
    request: ReviewConfigRequest,
  ): Promise<Result<LoadedReviewPresets, InvalidFileError | UnreadableFileError>>;
  /**
   * The check that the committed review-focus corpus reaches every workspace holding React source.
   */
  readonly reviewFocusReach: IReviewFocusReach;
  /**
   * Returns the rigidity screen over a violation counter built the same way as
   * {@link IRepository.ruleViolationCounter} builds one, asking the given judge.
   */
  rigidityScreen(judge: RuleDiffModelCaller): RigidityScreen;
  /**
   * The absolute directory the root manifest sits in.
   */
  readonly root: string;
  /**
   * Returns the library rule an identifier names.
   *
   * @throws {UnknownRuleError} If no file of the library carries the identifier.
   */
  rule(id: LocalRuleId | RuleId): Rule;
  ruleDiffBackground(options: RuleDiffBackgroundProcess): RuleDiffBackground;
  /**
   * The log of the findings dismissed as false positives, kept under this checkout's store folder.
   */
  readonly ruleDiffDismissals: RuleDiffDismissals;
  ruleDiffPass(options: RuleDiffPassProcess): RuleDiffPass;
  readonly ruleDiffRunRecords: RuleDiffRunRecords;
  /**
   * Builds the store of per-file verdicts, claims, aliases and run counts the after-the-write pass
   * keeps under this checkout's cache folder, measuring time over the given epoch-millisecond
   * clock.
   */
  ruleDiffVerdicts(options: RuleDiffVerdictsProcess): RuleDiffVerdicts;
  /**
   * Every rule in the rule library, the committed ones first and then the local ones, each group in
   * stem order.
   */
  readonly rules: readonly Rule[];
  /**
   * Returns the violation counter over the production gate table, asking the given judge.
   */
  ruleViolationCounter(judge: RuleDiffModelCaller): RuleViolationCounter;
  /**
   * Returns the models that declare a script: the root manifest's first, where it declares one,
   * then each declared workspace, in declaration order.
   */
  scriptOwners(script: string): readonly (IRootPackageJson | IWorkspace)[];
  scriptProgramOf(name: string): null | ScriptProgram;
  /**
   * Returns the markdown pages changed since a base revision that the section-structure rule
   * governs, a rule card and a generated page left out, each judged against its text at that base.
   */
  sectionStructurePages(base: string): ISectionStructurePages;
  /**
   * The checkout's Claude Code settings: the committed file and the per-machine one.
   */
  readonly settings: IClaudeSettings;
  /**
   * Reads the non-tooling workspaces two or more other workspaces declare as a workspace
   * dependency, each with the names of its dependents.
   */
  sharedWorkspaces(): Result<readonly SharedWorkspace[], RepositoryReadError>;
  /**
   * Returns the skill directory of a name under `.claude/skills/` that holds a `SKILL.md`, or null
   * where none does or the name is not a bare folder name.
   */
  skill(name: string): ISkill | null;
  /**
   * Every skill under `.claude/skills/`, a local one included, in directory-name order.
   */
  readonly skills: readonly ISkill[];
  /**
   * The declared workspaces the generated identifiers or their properties do not describe as they
   * are, in declaration order.
   */
  readonly staleWorkspaces: readonly IWorkspace[];
  readonly subagentTypes: readonly string[];
  /**
   * The declared workspaces whose manifest declares the tooling sub-type, in declaration order.
   */
  readonly toolingWorkspaces: readonly IWorkspace[];
  /**
   * Returns every file git tracks under a directory, as paths relative to that directory, which
   * for the root directory is the whole checkout.
   *
   * @throws {GitTrackedFilesError} If git exits unsuccessfully, as it does outside a repository.
   */
  trackedFiles(directory: IRepoPath): string[];
  /**
   * Every file git tracks in the whole checkout, as paths relative to the root.
   */
  readonly trackedPaths: readonly string[];
  /**
   * Lists the workspaces a workspace depends on directly or through another, in the order they are
   * reached, never the workspace itself.
   *
   * A dependency the options do not admit is left out and its own dependencies are not walked, and
   * one the options do not follow is reached but not walked past.
   */
  transitiveDependenciesOf(
    workspace: IWorkspace,
    options?: DependencyWalkOptions,
  ): readonly IWorkspace[];
  /**
   * The generated workspace identifiers no declared workspace answers to.
   */
  readonly unlistedIds: readonly WorkspaceId[];
  /**
   * Returns the check of a hand-written drawing's claims about the workflows against the skills,
   * agents and hooks git tracks in this checkout.
   */
  workflowDrawing(claims: WorkflowClaims): IWorkflowDrawing;
  /**
   * Returns the workspace an identifier names, typed to that identifier: the same instance
   * {@link IRepository.workspaces} lists.
   *
   * @throws {UnknownWorkspaceError} If the root manifest does not declare it.
   */
  workspace<I extends WorkspaceId>(id: I): IWorkspace<I>;
  /**
   * The workspace paths the root manifest declares, as written and in declaration order.
   *
   * @throws {WorkspaceGlobError} If the declared list holds a glob.
   */
  readonly workspacePaths: readonly string[];
  /**
   * Every workspace the root manifest declares, in declaration order.
   *
   * @throws {WorkspaceGlobError} If the declared list holds a glob.
   * @throws {DuplicateWorkspaceKeyError} If two package names reduce to one key.
   */
  readonly workspaces: readonly IWorkspace[];
  /**
   * Returns the declared workspaces whose manifest installs a package, in declaration order.
   */
  workspacesInstalling(name: string): readonly IWorkspace[];
}
