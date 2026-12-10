import { existsSync, readdirSync, statSync } from 'node:fs';
import { basename, join, relative, resolve, sep } from 'node:path';

import { RepoRoot } from '@tooling/lib/constants';
import type { Result, UnreadableFileError } from '@tooling/lib/errors';
import { FileNotFoundError, InvalidFileError } from '@tooling/lib/errors';
import { hasLocalMarker } from '@tooling/lib/local-files';
import type { RunCommand } from '@tooling/lib/processes';
import { runToEnd, spawnCommandWith } from '@tooling/lib/processes';

import type { ILibraryCompilation } from './compilation/index.mts';
import type {
  ChangedFile,
  ChangedFilesOptions,
  DependencyWalkOptions,
  IRepository,
  RepositoryOptions,
  RepositoryReadError,
  RevisionPath,
  ScriptProgram,
  SharedWorkspace,
  WorkspaceQuery,
} from './types.mts';
import type { RuleId } from '../../config/generated/rule-ids.mts';
import type { JsonFileModelError } from '../base/index.mts';
import type { CheckSettingsLoadOptions } from '../checks/index.mts';
import type {
  IAgentDefinition,
  IClaudeSettings,
  ISkill,
  LocatedBranchSessionsOptions,
} from '../claude/index.mts';
import type { FileChangeData, IBranchChange } from '../diff/index.mts';
import type {
  FlowRegionSubjects,
  IFlowRegions,
} from '../documentation/diagrams/flow-regions/index.mts';
import type {
  IWorkflowDrawing,
  WorkflowClaims,
} from '../documentation/diagrams/workflow-drawing/index.mts';
import type {
  LoadedReviewPresets,
  ReviewConfigRequest,
} from '../github/reviews/classifications/index.mts';
import type { ILintReport, LintResultData } from '../lint/index.mts';
import type {
  ExternalReferenceMatcher,
  IExternalReferences,
} from '../markdown/external-references/index.mts';
import type { ISectionStructurePages } from '../markdown/section-structure/index.mts';
import type { IRootPackageJson } from '../package-json/index.mts';
import type { IRepoPath } from '../path/index.mts';
import type { PrWorkflowSettingsLoadOptions } from '../pr-workflow/index.mts';
import type { IRebaseGit } from '../rebase/index.mts';
import type {
  CommittedRule,
  ILibraryRule,
  IReviewFocusReach,
  IRuleLibrary,
  LocalRule,
  LocalRuleId,
  Rule,
} from '../rules/index.mts';
import type {
  RuleDiffBackgroundProcess,
  RuleDiffModelCaller,
  RuleDiffPassProcess,
  RuleDiffVerdictsProcess,
} from '../rules/rule-diff/index.mts';
import type { ITechStack } from '../tech-stack/index.mts';
import type { IWorkspace } from '../workspace/types.mts';

import { JournalGrandfatheredPaths } from '../../config/journal-grandfathered.mts';
import { NodeManifest } from '../../config/monorepo.mts';
import { Paths } from '../../config/paths.mts';
import { CommittedPrWorkflowConfigFile } from '../../config/pr-workflow.mts';
import { BuiltInAgentTypes, NavigationPages, RuleCorpus } from '../../config/rules.mts';
import { DeliveryModel, WorkspaceId } from '../../config/workspaces.mts';
import {
  DuplicateWorkspaceKeyError,
  GitChangedFilesError,
  GitLocalFilesError,
  GitTrackedFilesError,
  UnknownRuleError,
  UnknownWorkspaceError,
  WorkspaceGlobError,
} from '../../errors/index.mts';
import { Lazy } from '../base/index.mts';
import { CheckSettings } from '../checks/index.mts';
import {
  AgentDefinition,
  BranchSessions,
  ClaudeSettings,
  ClaudeSettingsFile,
  SessionRecordCache,
  Skill,
} from '../claude/index.mts';
import { BranchChange } from '../diff/index.mts';
import { FlowRegions } from '../documentation/diagrams/flow-regions/index.mts';
import { WorkflowDrawing } from '../documentation/diagrams/workflow-drawing/index.mts';
import { DocumentZones } from '../documentation/document-zones/index.mts';
import { FeatureGraph, FeatureOrderFile, FeatureOrderFileName } from '../feature-graph/index.mts';
import { ReviewConfigFile } from '../github/reviews/classifications/index.mts';
import { ImportGraph, SourceReach } from '../imports/index.mts';
import { DesignJournal } from '../journal/index.mts';
import { DeprecatedDeclarations } from '../jsdoc/index.mts';
import { LintReport } from '../lint/index.mts';
import { CheckWaivers } from '../local-verifying/index.mts';
import { ExternalReferences } from '../markdown/external-references/index.mts';
import { SectionStructurePages } from '../markdown/section-structure/index.mts';
import { RootPackageJson } from '../package-json/index.mts';
import { CheckoutLocator, RepoPath } from '../path/index.mts';
import { PrWorkflowSettings } from '../pr-workflow/index.mts';
import { ConflictResolverManifest, RebaseConflicts, RebaseScope } from '../rebase/index.mts';
import { binaryFrom, moduleFrom } from '../resolution.mts';
import {
  isCommittedRule,
  isLocalRule,
  LibraryRule,
  namesLocalRule,
  RuleLibrary,
} from '../rules/index.mts';
import { RigidityScreen } from '../rules/rigidity/index.mts';
import {
  RuleDiffBackground,
  RuleDiffDismissals,
  RuleDiffPass,
  RuleDiffRunRecords,
  RuleDiffVerdicts,
} from '../rules/rule-diff/index.mts';
import { RuleViolationCounter } from '../rules/rule-violations/index.mts';
import { GateTable } from '../rules/selection/gates/index.mts';
import { ReviewFocusReach } from '../rules/selection/reviewing/focus-reach.mts';
import { TechStack } from '../tech-stack/index.mts';
import { CiPullRequestTriggers } from '../workflow/index.mts';
import { Workspace } from '../workspace/workspace.mts';

import { LibraryCompilation } from './compilation/index.mts';

const DependencyTreeExclusion = ':(exclude,glob)**/node_modules/**';

/**
 * Defines the statuses in `git diff --name-status -z` output that carry two paths, base first: a
 * rename and a copy, each written as its letter followed by a similarity score.
 *
 * Every other status carries one path.
 */
const PathPairStatus = /^[CR]\d*$/;

/**
 * Defines the characters that mark a `workspaces` entry as a glob rather than a literal path.
 *
 * Yarn expands every glob form in that array, character classes, braces and negation as well as
 * `*`, so an entry carrying any of them names directories no literal reading of it finds.
 */
const WorkspaceGlobPattern = /[*?[\]{}!]/;

const isWorkspaceOfId = <I extends WorkspaceId>(
  candidate: IWorkspace | IWorkspace<I>,
  id: I,
): candidate is IWorkspace<I> => candidate.slug === id;

/**
 * Resolves the models of what one checkout holds, each built lazily on first read.
 */
export class Repository implements IRepository {
  private static cachedCurrent: null | Repository = null;
  public readonly cwd: string;
  public readonly root: string;
  readonly #agents = new Lazy((): readonly IAgentDefinition[] => {
    if (!existsSync(this.resolve(Paths.agents))) {
      return [];
    }
    return readdirSync(this.resolve(Paths.agents))
      .filter(file => file.endsWith('.md'))
      .toSorted()
      .map(file => AgentDefinition.at(join(this.resolve(Paths.agents), file)));
  });
  readonly #checkWaivers = new Lazy(() => CheckWaivers.at({ root: this.root }));
  readonly #ciPullRequestTriggers = new Lazy(() => CiPullRequestTriggers.at({ root: this.root }));
  readonly #run: RunCommand;
  readonly #deprecatedDeclarations = new Lazy(() =>
    DeprecatedDeclarations.at({ root: this.root, run: this.#run }),
  );
  readonly #documentZones = new Lazy(() =>
    DocumentZones.at({ paths: this.trackedPaths, root: this.root }),
  );
  readonly #featureGraphs = new Lazy((): readonly FeatureGraph[] =>
    this.workspaces
      .filter(workspace => workspace.holds(FeatureOrderFileName))
      .map(workspace =>
        FeatureGraph.of({
          imports: this.imports,
          listFiles: directory => this.trackedFiles(RepoPath.of(directory)),
          order: FeatureOrderFile.at(workspace.directoryOf(FeatureOrderFileName)).order,
          workspace,
        }),
      ),
  );
  readonly #imports = new Lazy(() => ImportGraph.at(this.root));
  readonly #journal = new Lazy(
    (): DesignJournal =>
      DesignJournal.at({
        grandfathered: JournalGrandfatheredPaths,
        paths: this.trackedPaths,
        root: this.root,
      }),
  );
  readonly #libraries = new Lazy(() => new LibraryCompilation(this));
  readonly #locator: CheckoutLocator;
  readonly #reviewFocusReach = new Lazy(() => ReviewFocusReach.of(this));
  readonly #ruleDiffDismissals = new Lazy(() => RuleDiffDismissals.at({ root: this.root }));
  readonly #ruleDiffRunRecords = new Lazy(() => RuleDiffRunRecords.at({ root: this.root }));
  readonly #rules = new Lazy((): readonly Rule[] => {
    if (!existsSync(this.resolve(Paths['rule-library']))) {
      return [];
    }

    const library = readdirSync(this.resolve(Paths['rule-library']), {
      encoding: 'utf8',
      recursive: true,
    })
      .filter(file => file.endsWith('.md') && !NavigationPages.has(basename(file)))
      .map(file => file.slice(0, -'.md'.length))
      .toSorted()
      .map((stem): ILibraryRule => {
        const corpus = namesLocalRule(stem) ? RuleCorpus.Local : RuleCorpus.Committed;
        return LibraryRule.at(this.root, { corpus, stem }, { rules: () => this.rules });
      });
    return [...library.filter(isCommittedRule), ...library.filter(isLocalRule)];
  });
  readonly #settings = new Lazy(
    () =>
      new ClaudeSettings(
        ClaudeSettingsFile.at(this.resolve(Paths.claude.settings)),
        ClaudeSettingsFile.at(this.resolve(Paths.claude['settings-local'])),
      ),
  );
  readonly #skills = new Lazy((): readonly ISkill[] => {
    if (!existsSync(this.resolve(Paths.skills))) {
      return [];
    }
    return readdirSync(this.resolve(Paths.skills))
      .toSorted()
      .map(name => join(this.resolve(Paths.skills), name))
      .filter(directory => Skill.isSkillDirectory(directory))
      .map(directory => Skill.at(directory));
  });
  readonly #subagentTypes = new Lazy((): readonly string[] => [
    ...BuiltInAgentTypes,
    ...this.agents.map(agent => basename(agent.path, '.md')),
  ]);
  readonly #techStack = new Lazy(() => TechStack.of(this));
  readonly #trackedPaths = new Lazy((): readonly string[] => this.trackedFiles(RepoPath.root()));
  private cachedPackageJson: IRootPackageJson | null = null;
  private cachedWorkspaces: null | readonly IWorkspace[] = null;

  private constructor(root: string, cwd: string, run: RunCommand) {
    this.cwd = cwd;
    this.root = root;
    this.#locator = new CheckoutLocator(root, cwd);
    this.#run = run;
  }

  public get absentWorkspaces(): readonly string[] {
    return this.packageJson.workspacePaths.filter(
      path =>
        !WorkspaceGlobPattern.test(path) &&
        statSync(this.resolve(path), { throwIfNoEntry: false })?.isDirectory() !== true,
    );
  }

  public get agents(): readonly IAgentDefinition[] {
    return this.#agents.value;
  }

  public get allScriptNames(): ReadonlySet<string> {
    return new Set([
      ...this.packageJson.scripts.names,
      ...this.workspaces.flatMap(workspace => workspace.scripts.names),
    ]);
  }

  public get checkWaivers(): CheckWaivers {
    return this.#checkWaivers.value;
  }

  public get ciPullRequestTriggers(): CiPullRequestTriggers {
    return this.#ciPullRequestTriggers.value;
  }

  public get committedAgents(): readonly IAgentDefinition[] {
    return this.agents.filter(agent => !agent.isLocal);
  }

  public get committedRules(): readonly CommittedRule[] {
    return this.rules.filter(isCommittedRule);
  }

  public get committedSkills(): readonly ISkill[] {
    return this.skills.filter(skill => !skill.isLocal && !skill.isGenerated);
  }

  public get declaredWorkspacePaths(): readonly string[] {
    return this.literalWorkspacePaths().data ?? [];
  }

  public get deprecatedDeclarations(): DeprecatedDeclarations {
    return this.#deprecatedDeclarations.value;
  }

  public get documentZones(): DocumentZones {
    return this.#documentZones.value;
  }

  /**
   * The feature graph of each workspace that declares a feature order.
   */
  public get featureGraphs(): readonly FeatureGraph[] {
    return this.#featureGraphs.value;
  }

  public get imports(): ImportGraph {
    return this.#imports.value;
  }

  public get isStale(): boolean {
    return (
      this.workspaces.length !== Object.keys(WorkspaceId).length ||
      this.workspaces.some(workspace => workspace.isStale)
    );
  }

  public get journal(): DesignJournal {
    return this.#journal.value;
  }

  public get libraries(): ILibraryCompilation {
    return this.#libraries.value;
  }

  public get localRules(): readonly LocalRule[] {
    return this.rules.filter(isLocalRule);
  }

  public get packageJson(): IRootPackageJson {
    const cached = this.cachedPackageJson;
    if (cached !== null) {
      return cached;
    }
    const packageJson = RootPackageJson.from({ path: this.root }, this);
    this.cachedPackageJson = packageJson;
    return packageJson;
  }

  public get productWorkspaces(): readonly IWorkspace[] {
    return this.workspaces.filter(workspace => !workspace.isTooling);
  }

  public get reviewFocusReach(): IReviewFocusReach {
    return this.#reviewFocusReach.value;
  }

  public get ruleDiffDismissals(): RuleDiffDismissals {
    return this.#ruleDiffDismissals.value;
  }

  public get ruleDiffRunRecords(): RuleDiffRunRecords {
    return this.#ruleDiffRunRecords.value;
  }

  public get rules(): readonly Rule[] {
    return this.#rules.value;
  }

  public get settings(): IClaudeSettings {
    return this.#settings.value;
  }

  public get skills(): readonly ISkill[] {
    return this.#skills.value;
  }

  public get staleWorkspaces(): readonly IWorkspace[] {
    return this.workspaces.filter(workspace => workspace.isStale);
  }

  public get subagentTypes(): readonly string[] {
    return this.#subagentTypes.value;
  }

  public get techStack(): ITechStack {
    return this.#techStack.value;
  }

  public get toolingWorkspaces(): readonly IWorkspace[] {
    return this.workspaces.filter(workspace => workspace.isTooling);
  }

  public get trackedPaths(): readonly string[] {
    return this.#trackedPaths.value;
  }

  public get unlistedIds(): readonly WorkspaceId[] {
    const listed = new Set(this.workspaces.map(workspace => workspace.slug));
    return Object.values(WorkspaceId).filter(id => !listed.has(id));
  }

  public get workspacePaths(): readonly string[] {
    const paths = this.packageJson.workspacePaths;
    const glob = paths.find(path => WorkspaceGlobPattern.test(path));
    if (glob !== undefined) {
      throw new WorkspaceGlobError({ reference: glob });
    }
    return paths;
  }

  public get workspaces(): readonly IWorkspace[] {
    const cached = this.cachedWorkspaces;
    if (cached !== null) {
      return cached;
    }
    const workspaces = this.workspacePaths.map(path => this.workspaceUnderRoot(path));

    const repeated = workspaces.find(
      (workspace, index) => workspaces.findIndex(other => other.key === workspace.key) !== index,
    );

    if (repeated !== undefined) {
      throw new DuplicateWorkspaceKeyError({ key: repeated.key });
    }
    this.cachedWorkspaces = workspaces;
    return workspaces;
  }

  private static attempted<T>(read: () => T): Result<T, RepositoryReadError> {
    try {
      return { data: read() };
    } catch (error) {
      if (
        ((error instanceof FileNotFoundError || error instanceof InvalidFileError) &&
          error.fileName === NodeManifest) ||
        error instanceof WorkspaceGlobError ||
        error instanceof DuplicateWorkspaceKeyError
      ) {
        return { error };
      }
      throw error;
    }
  }

  /**
   * Reads the files a `git diff --name-status -z` listing names, each with its base path and its
   * current path.
   */
  private static changesIn(listing: string): ChangedFile[] {
    const changes: ChangedFile[] = [];
    let status: null | string = null;
    let basePath: null | string = null;
    for (const field of listing.split('\0').filter(entry => entry !== '')) {
      if (status === null) {
        status = field;
      } else if (basePath === null && PathPairStatus.test(status)) {
        basePath = field;
      } else {
        changes.push({ basePath: basePath ?? field, path: field });
        status = null;
        basePath = null;
      }
    }
    return changes;
  }

  private contains(workspace: IWorkspace, candidate: string): boolean {
    return (
      candidate === workspace.directory || candidate.startsWith(`${workspace.directory}${sep}`)
    );
  }

  private filesAt(path: string): string[] {
    const absolute = this.resolve(path);
    if (statSync(absolute, { throwIfNoEntry: false })?.isDirectory() !== true) {
      return [path];
    }
    return readdirSync(absolute, { encoding: 'utf8', recursive: true })
      .filter(
        entry => statSync(join(absolute, entry), { throwIfNoEntry: false })?.isFile() === true,
      )
      .map(entry => `${path}/${entry}`);
  }

  private isMatch(
    workspace: IWorkspace,
    query: Exclude<WorkspaceQuery, { readonly path: string }>,
  ): boolean {
    return query.id === undefined ? workspace.name === query.name : workspace.slug === query.id;
  }

  /**
   * Builds the workspace the root manifest declares at a path, reading its manifest under the
   * repository root alone.
   *
   * A path the root manifest declares is relative to the root, so a manifest found under the
   * working directory instead belongs to some other checkout or fixture, and reading it would give
   * the workspace a path outside this one.
   */
  private workspaceUnderRoot(path: string): Workspace {
    return Workspace.of({ path: this.resolve(path) }, this);
  }

  public static at(
    root: string,
    { cwd = process.cwd(), run = spawnCommandWith(process.env) }: RepositoryOptions = {},
  ): Repository {
    return new Repository(root, cwd, run);
  }

  /**
   * Returns the repository the process runs in, which is the one holding this checkout's tooling.
   */
  public static current(): Repository {
    const cached = Repository.cachedCurrent;
    if (cached !== null) {
      return cached;
    }
    const current = Repository.at(RepoRoot);
    Repository.cachedCurrent = current;
    return current;
  }

  public absentWorkspacePaths(): Result<readonly string[], RepositoryReadError> {
    return Repository.attempted(() => this.absentWorkspaces);
  }

  public agent(name: string): IAgentDefinition | null {
    const path = this.resolve(Paths.agents.join(`${name}.md`));
    return statSync(path, { throwIfNoEntry: false })?.isFile() === true
      ? AgentDefinition.at(path)
      : null;
  }

  public binaryOf(name: string): string {
    return binaryFrom(this.root, name);
  }

  public branchChange(base: string, files: readonly FileChangeData[]): IBranchChange {
    return BranchChange.of(base, files);
  }

  public candidatesOf(path: string): string[] {
    return this.#locator.candidatesOf(path);
  }

  public changedFiles(
    since: string,
    { deletions = false, pathspecs = [], untracked = true }: ChangedFilesOptions = {},
  ): string[] {
    const diff = runToEnd(
      this.#run,
      [
        'git',
        'diff',
        '--name-only',
        '-z',
        '--no-renames',
        ...(deletions ? [] : ['--diff-filter=d']),
        since,
        '--',
        ...pathspecs,
      ],
      { cwd: this.root },
    );

    if (diff.status !== 0) {
      throw new GitChangedFilesError({ result: diff, since });
    }

    const added = untracked
      ? runToEnd(
          this.#run,
          ['git', 'ls-files', '-z', '--others', '--exclude-standard', '--', ...pathspecs],
          { cwd: this.root },
        )
      : null;

    if (added !== null && added.status !== 0) {
      throw new GitChangedFilesError({ result: added, since });
    }
    return [
      ...new Set(
        [diff.stdout, added?.stdout ?? ''].flatMap(listing =>
          listing.split('\0').filter(path => path !== ''),
        ),
      ),
    ].toSorted();
  }

  public changedFilesWithBasePaths(
    since: string,
    { deletions = false, pathspecs = [], untracked = true }: ChangedFilesOptions = {},
  ): readonly ChangedFile[] {
    const diff = runToEnd(
      this.#run,
      [
        'git',
        'diff',
        '--name-status',
        '-z',
        '-M',
        ...(deletions ? [] : ['--diff-filter=d']),
        since,
        '--',
        ...pathspecs,
      ],
      { cwd: this.root },
    );

    if (diff.status !== 0) {
      throw new GitChangedFilesError({ result: diff, since });
    }

    const added = untracked
      ? runToEnd(
          this.#run,
          ['git', 'ls-files', '-z', '--others', '--exclude-standard', '--', ...pathspecs],
          { cwd: this.root },
        )
      : null;

    if (added !== null && added.status !== 0) {
      throw new GitChangedFilesError({ result: added, since });
    }
    const changes = Repository.changesIn(diff.stdout);
    const listed = new Set(changes.map(change => change.path));
    return [
      ...changes,
      ...(added?.stdout ?? '')
        .split('\0')
        .flatMap(path => (path === '' || listed.has(path) ? [] : [{ basePath: path, path }])),
    ].toSorted((first, second) => (first.path < second.path ? -1 : 1));
  }

  public checkSettings(options: Omit<CheckSettingsLoadOptions, 'root'>): Promise<CheckSettings> {
    return CheckSettings.load({ ...options, root: this.root });
  }

  public compiledDependenciesOf(name: string): readonly IWorkspace[] {
    const byName = new Map(this.workspaces.map(workspace => [workspace.name, workspace]));
    const root = byName.get(name);
    if (root === undefined) {
      throw new UnknownWorkspaceError({ reference: name });
    }
    const reached = new Map<string, IWorkspace>();
    const pending = [...root.packageJson.dependencies.workspaceEdges];
    for (let dependency = pending.pop(); dependency !== undefined; dependency = pending.pop()) {
      const workspace = byName.get(dependency);
      if (workspace !== undefined && !reached.has(workspace.name)) {
        reached.set(workspace.name, workspace);
        pending.push(...workspace.packageJson.dependencies.workspaceEdges);
      }
    }
    return [...reached.values()].filter(
      workspace => workspace.packageJson.delivery.member === DeliveryModel.Compiled,
    );
  }

  public consumersOf(name: string): readonly IWorkspace[] {
    return this.workspaces.filter(workspace =>
      workspace.workspaceDependencies.some(dependency => dependency.name === name),
    );
  }

  public declaredName(path: string): Result<string, RepositoryReadError> {
    return Repository.attempted(() => this.workspaceUnderRoot(path).name);
  }

  public declaredNames(): Result<readonly string[], RepositoryReadError> {
    return Repository.attempted(() =>
      this.workspacePaths.flatMap(path => {
        const workspace = this.workspaceUnderRoot(path);
        return workspace.target === null
          ? [workspace.name]
          : [workspace.name, workspace.target.name];
      }),
    );
  }

  public declaredTarget(path: string): Result<IWorkspace['target'], RepositoryReadError> {
    return Repository.attempted(() => this.workspaceUnderRoot(path).target);
  }

  public externalReferences(matcher: ExternalReferenceMatcher): IExternalReferences {
    return ExternalReferences.at(this, matcher);
  }

  public fileAtRevision({ path, revision }: RevisionPath): null | string {
    const shown = runToEnd(this.#run, ['git', 'show', `${revision}:${path}`], { cwd: this.root });
    return shown.status === 0 ? shown.stdout : null;
  }

  public findWorkspace(query: WorkspaceQuery): IWorkspace | null {
    if (query.path !== undefined) {
      for (const candidate of this.candidatesOf(query.path)) {
        const found = this.workspaces.find(workspace => this.contains(workspace, candidate));
        if (found !== undefined) {
          return found;
        }
      }
      return null;
    }
    return this.workspaces.find(workspace => this.isMatch(workspace, query)) ?? null;
  }

  public flowRegions(subjects: FlowRegionSubjects): IFlowRegions {
    return FlowRegions.at(this, subjects);
  }

  public library(corpus: RuleCorpus): IRuleLibrary {
    return RuleLibrary.at(this.root, corpus, {
      agents: () => this.committedAgents,
      trackedFiles: () => this.trackedPaths,
    });
  }

  public lintReport(results: readonly LintResultData[]): ILintReport {
    return LintReport.of(results, this.root);
  }

  public literalWorkspacePaths(): Result<readonly string[], RepositoryReadError> {
    return Repository.attempted(() =>
      this.packageJson.workspacePaths.filter(path => !WorkspaceGlobPattern.test(path)),
    );
  }

  public localFiles(directory: IRepoPath): string[] {
    const result = runToEnd(
      this.#run,
      [
        'git',
        'ls-files',
        '-z',
        '--others',
        '--ignored',
        '--exclude-standard',
        '--',
        directory.path,
        DependencyTreeExclusion,
      ],
      { cwd: this.root },
    );

    if (result.status !== 0) {
      throw new GitLocalFilesError({ directory: directory.path, result });
    }
    return result.stdout
      .split('\0')
      .filter(
        file =>
          (file === directory.path || file.startsWith(directory.withTrailingSlash)) &&
          !file.endsWith('/') &&
          hasLocalMarker(file),
      )
      .flatMap(file => this.filesAt(file))
      .map(file => file.slice(directory.withTrailingSlash.length))
      .toSorted();
  }

  public moduleOf(name: string): string {
    return moduleFrom(this.root, name);
  }

  public presentWorkspaces(): Result<readonly IWorkspace[], RepositoryReadError> {
    return Repository.attempted(() =>
      this.packageJson.workspacePaths
        .filter(
          path =>
            !WorkspaceGlobPattern.test(path) &&
            statSync(this.resolve(join(path, 'package.json')), {
              throwIfNoEntry: false,
            })?.isFile() === true,
        )
        .map(path => this.workspaceUnderRoot(path)),
    );
  }

  /**
   * Loads this checkout's pull request workflow settings.
   */
  public prWorkflow(
    options: Omit<PrWorkflowSettingsLoadOptions, 'root'>,
  ): Promise<PrWorkflowSettings> {
    return PrWorkflowSettings.load({ ...options, root: this.root });
  }

  public readConflictResolverManifest(
    path: string,
  ): Result<ConflictResolverManifest, JsonFileModelError> {
    return ConflictResolverManifest.read(path);
  }

  public readLintReport(path: string): Result<ILintReport, JsonFileModelError> {
    return LintReport.read(path, { root: this.root });
  }

  public rebaseConflicts(git: IRebaseGit): RebaseConflicts {
    return RebaseConflicts.at({ git });
  }

  public rebaseScope(git: IRebaseGit): RebaseScope {
    return RebaseScope.at({ git, imports: this.imports });
  }

  public relativeOf(path: string): string {
    return RepoPath.normalized(relative(this.root, resolve(this.root, path)));
  }

  public resolve(path: Pick<IRepoPath, 'path'> | string): string {
    return join(this.root, RepoPath.normalized(typeof path === 'string' ? path : path.path));
  }

  public reviewConfig(
    request: ReviewConfigRequest,
  ): Promise<Result<LoadedReviewPresets, InvalidFileError | UnreadableFileError>> {
    return ReviewConfigFile.load({
      ...ReviewConfigFile.localConfigOf(request, this.root),
      committedPath: this.resolve(CommittedPrWorkflowConfigFile),
      importModule: request.importModule,
    });
  }

  public rigidityScreen(judge: RuleDiffModelCaller): RigidityScreen {
    return RigidityScreen.of({ counter: this.ruleViolationCounter(judge) });
  }

  public rule(id: LocalRuleId | RuleId): Rule {
    const rule = this.rules.find(candidate => candidate.stem === id);
    if (rule === undefined) {
      throw new UnknownRuleError({ stem: id });
    }
    return rule;
  }

  public ruleDiffBackground(options: RuleDiffBackgroundProcess): RuleDiffBackground {
    return RuleDiffBackground.of({
      ...options,
      root: this.root,
      rules: RuleLibrary.at(this.root, RuleCorpus.Committed),
      verdicts: this.ruleDiffVerdicts({ clock: options.clock }),
    });
  }

  public ruleDiffPass({ epochClock, ...options }: RuleDiffPassProcess): RuleDiffPass {
    return RuleDiffPass.of({
      ...options,
      deprecations: this.deprecatedDeclarations,
      dismissals: this.ruleDiffDismissals,
      library: this.library(RuleCorpus.Committed),
      records: this.ruleDiffRunRecords,
      root: this.root,
      verdicts: this.ruleDiffVerdicts({ clock: epochClock }),
    });
  }

  public ruleDiffVerdicts(options: RuleDiffVerdictsProcess): RuleDiffVerdicts {
    return RuleDiffVerdicts.at({ ...options, root: this.root });
  }

  public ruleViolationCounter(judge: RuleDiffModelCaller): RuleViolationCounter {
    return RuleViolationCounter.of({ gates: GateTable.Production, judge });
  }

  public scriptOwners(script: string): readonly (IRootPackageJson | IWorkspace)[] {
    return [
      ...(this.packageJson.scripts.has(script) ? [this.packageJson] : []),
      ...this.workspaces.filter(workspace => workspace.packageJson.scripts.has(script)),
    ];
  }

  public scriptProgramOf(name: string): null | ScriptProgram {
    const call = this.packageJson.scripts.workspaceCallOf(name);
    if (call === null) {
      return null;
    }
    const workspace = this.findWorkspace({ name: call.workspace });
    if (workspace === null) {
      return null;
    }
    const program = workspace.scripts.nodeProgramOf(call.script);
    return program === null
      ? null
      : { args: [...program.args, ...call.args], entry: join(workspace.directory, program.entry) };
  }

  public sectionStructurePages(base: string): ISectionStructurePages {
    return SectionStructurePages.at(this, base);
  }

  public sessions(options: Omit<LocatedBranchSessionsOptions, 'cache'>): BranchSessions {
    return BranchSessions.ofLocated({ ...options, cache: SessionRecordCache.at(this.root) });
  }

  public sharedWorkspaces(): Result<readonly SharedWorkspace[], RepositoryReadError> {
    return Repository.attempted(() =>
      this.workspaces
        .filter(workspace => !workspace.isTooling)
        .map(workspace => ({
          dependents: this.consumersOf(workspace.name),
          workspace,
        }))
        .filter(shared => shared.dependents.length >= 2),
    );
  }

  public skill(name: string): ISkill | null {
    if (name === '.' || name === '..' || name.includes('/') || name.includes('\\')) {
      return null;
    }

    const directory = this.resolve(Paths.skills.join(name));
    return Skill.isSkillDirectory(directory) ? Skill.at(directory) : null;
  }

  public sourceReach(listFiles: (directory: string) => readonly string[]): SourceReach {
    return SourceReach.of({ imports: this.imports, listFiles });
  }

  public trackedFiles(directory: IRepoPath): string[] {
    const isRoot = directory.path === '';
    const result = runToEnd(
      this.#run,
      ['git', 'ls-files', '-z', ...(isRoot ? [] : ['--', directory.path])],
      { cwd: this.root },
    );

    if (result.status !== 0) {
      throw new GitTrackedFilesError({ directory: directory.path, result });
    }
    const prefix = isRoot ? '' : directory.withTrailingSlash;
    return result.stdout
      .split('\0')
      .filter(file => file !== '' && file.startsWith(prefix))
      .map(file => file.slice(prefix.length));
  }

  public transitiveDependenciesOf(
    workspace: IWorkspace,
    { admits = () => true, follows = () => true, runtimeOnly = false }: DependencyWalkOptions = {},
  ): readonly IWorkspace[] {
    const dependenciesOf = (dependent: IWorkspace): IWorkspace[] =>
      (runtimeOnly ? dependent.dependencies.runtime : dependent.dependencies.installed).flatMap(
        name => {
          const dependency = this.findWorkspace({ name });
          return dependency === null || !admits(dependency) ? [] : [dependency];
        },
      );

    const reached = new Map<string, IWorkspace>();
    const queue = dependenciesOf(workspace);
    for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
      if (next.name === workspace.name || reached.has(next.name)) {
        continue;
      }
      reached.set(next.name, next);
      if (follows(next)) {
        queue.push(...dependenciesOf(next));
      }
    }
    return [...reached.values()];
  }

  public workflowDrawing(claims: WorkflowClaims): IWorkflowDrawing {
    return WorkflowDrawing.at(this, claims);
  }

  public workspace<I extends WorkspaceId>(id: I): IWorkspace<I> {
    for (const candidate of this.workspaces) {
      if (isWorkspaceOfId(candidate, id)) {
        return candidate;
      }
    }
    throw new UnknownWorkspaceError({ reference: id });
  }

  public workspacesInstalling(name: string): readonly IWorkspace[] {
    return this.workspaces.filter(workspace => workspace.dependencies.installed.includes(name));
  }

  public writeConflictResolverManifest(path: string, paths: readonly string[]): void {
    ConflictResolverManifest.of(path, paths).write();
  }
}
