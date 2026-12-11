import type { RuleTreeKey } from '../model/rules/trees.mts';

import { JavaScriptExtensions, StylesheetExtensions, TypeScriptExtensions } from './extensions.mts';
import { AgentId, RuleId } from './generated/index.mts';
import { FolderGroups } from './monorepo.mts';
import { Paths } from './paths.mts';
import { RuleBundleSkillPrefix } from './rule-bundle-kinds.mts';

export { RuleId } from './generated/index.mts';

/**
 * Defines the JSDoc leaves a block can hold a write on, by the kind of declaration a block sits
 * above: a component's leaf and the file's.
 *
 * Every other leaf decides whether its declaration earns a block at all, and a declaration with no
 * block is exactly where that decision is made, so those hold on path alone.
 */
export const BlockGatedRules = [RuleId.JsdocComponents, RuleId.JsdocFile] as const;

/**
 * Defines the rules that govern the reason a directive comment carries.
 */
export const DirectiveReasonRules = [RuleId.EscapeHatches, RuleId.EslintDisables] as const;

/**
 * Defines the rules a construct in the text can hold a write on, in the order the write gate tests
 * them and reports what it found.
 *
 * Most are a rule about a construct a pattern can find in the file, so a file that does not carry
 * the construct cannot break it.
 */
export const TextGatedRules = [
  RuleId.JsdocComponents,
  RuleId.JsdocExtractionComponents,
  RuleId.FunctionDeclarations,
  RuleId.SourceText,
  RuleId.Strings,
  RuleId.VariableNaming,
  RuleId.FileNames,
  RuleId.Barrels,
  RuleId.BrowserBundleImports,
  RuleId.TypesInterfaces,
  RuleId.OptionalKeys,
  RuleId.ClassNameAbstraction,
  RuleId.JsdocExtractionClassLists,
  RuleId.NamedImports,
  RuleId.Spacing,
  RuleId.ComponentFiles,
  RuleId.HookFiles,
  RuleId.InternalPaths,
  RuleId.StylesheetCommentFormat,
  RuleId.StylesheetCommentContent,
  RuleId.ProseStyle,
  RuleId.CompleteSentences,
  RuleId.SpecStructure,
  RuleId.PartialModuleMocks,
  RuleId.TryScope,
  RuleId.ErrorSurfacing,
  RuleId.CustomErrors,
  RuleId.ResultPattern,
  RuleId.AsyncConcurrency,
  RuleId.Collections,
  RuleId.BooleanSwitchStatements,
  RuleId.DateTime,
  RuleId.EnvironmentVariables,
  RuleId.TypeGuards,
  RuleId.DiscriminatedUnions,
  RuleId.IndexedAccess,
  RuleId.ObjectMapping,
  RuleId.StringTypes,
  RuleId.FunctionSignatures,
  RuleId.LookupMisses,
  RuleId.EscapeHatches,
  RuleId.EslintDisables,
  RuleId.Comments,
  RuleId.JsdocFormat,
  RuleId.JsdocExtractionFunctions,
  RuleId.JsdocExtractionValues,
  RuleId.DebugOutput,
  RuleId.Secrets,
  RuleId.ExternalReferences,
  RuleId.ToolingLayers,
  RuleId.ToolingContract,
  RuleId.ErrorBoundaries,
  RuleId.RouteContainers,
  RuleId.RouteAuthentication,
  RuleId.SearchParamWrites,
  RuleId.LoaderWaterfalls,
  RuleId.BundleSplitting,
  RuleId.WebStorageAccess,
  RuleId.GraphqlClientCalls,
  RuleId.GraphqlFragmentMasking,
  RuleId.RestClientReads,
  RuleId.ContentDictionaries,
  RuleId.EslintGuardrails,
  RuleId.TypescriptConfig,
  RuleId.RelativeImports,
  RuleId.ClassName,
  RuleId.ReactComposition,
  RuleId.EffectEvents,
  RuleId.PropFunneling,
  RuleId.RestProps,
  RuleId.RootProps,
  RuleId.StateModeling,
  RuleId.PendingStateMembers,
  RuleId.EffectLastResort,
  RuleId.EffectStateResets,
  RuleId.EventSideEffects,
  RuleId.EffectSubscriptionTeardown,
  RuleId.EffectDependencyNarrowing,
  RuleId.HookEventCallbacks,
  RuleId.HookCallbackStability,
  RuleId.HookCallbackNaming,
  RuleId.HookResultBinding,
  RuleId.RenderSubscriptions,
  RuleId.ContextChangeRates,
  RuleId.RepeatingSourceSetters,
  RuleId.NonPrimitiveDefaults,
  RuleId.RefHeldSamples,
  RuleId.DerivedValues,
  RuleId.MemoizationCost,
  RuleId.StateUpdaters,
  RuleId.LazyStateInitializers,
  RuleId.NestedComponentDeclarations,
  RuleId.BarrelImports,
  RuleId.LazyLoadedComponents,
  RuleId.LoaderPayloads,
  RuleId.DataFetchingPlacement,
  RuleId.ClientOnlyComponents,
  RuleId.ServerModuleState,
  RuleId.ConditionalRendering,
  RuleId.PreferContentText,
  RuleId.SlotProps,
  RuleId.ButtonIcons,
  RuleId.ButtonLoadingTrigger,
  RuleId.ButtonSizeWhenLoading,
  RuleId.MenuItemLabels,
  RuleId.ComponentLayout,
  RuleId.ComponentIndependence,
  RuleId.ContainerCoupling,
  RuleId.ReactDecomposition,
  RuleId.EnumAliases,
  RuleId.EnumProps,
  RuleId.IdentifierSets,
  RuleId.SetNaming,
  RuleId.AssertionStyle,
  RuleId.DomQueries,
  RuleId.SafetyStandards,
  RuleId.TestingComments,
  RuleId.StylesheetCommentApplications,
  RuleId.CodeBlocks,
  RuleId.CodeExamples,
  RuleId.StructureScripts,
  RuleId.WorkspaceTesting,
  RuleId.CiSuperset,
  RuleId.PrettierConfiguration,
  RuleId.ExplicitExports,
  RuleId.StructureLayout,
  RuleId.PackagesContract,
  RuleId.PathAliases,
  RuleId.FolderGroups,
  RuleId.SingleVersionPolicy,
  RuleId.DependencyDirection,
  RuleId.Dependents,
  RuleId.MirroredCrossReferences,
  RuleId.ToolingModels,
  RuleId.AgentFrontmatter,
] as const;

export type TextGatedRule = (typeof TextGatedRules)[number];

export type GatedRule = (typeof BlockGatedRules)[number] | TextGatedRule;

/**
 * Defines the rules that decide where a file goes and what it is called.
 */
export const PlacementRules = [
  RuleId.ApiContractLayout,
  RuleId.KitchenLegacyPlacement,
  RuleId.CookbookLegacyPlacement,
  RuleId.ComponentFiles,
  RuleId.ComponentGraduation,
  RuleId.ComponentPlacement,
  RuleId.ContentDictionaries,
  RuleId.DocumentPlacement,
  RuleId.DomainPlacement,
  RuleId.FileNames,
  RuleId.FolderGroups,
  RuleId.FrontendLayout,
  RuleId.FrontendParity,
  RuleId.PantryConsoleLegacyPlacement,
  RuleId.Modularization,
  RuleId.NameSpecificity,
  RuleId.SkillNames,
  RuleId.SpecPlacement,
  RuleId.StructureLayout,
  RuleId.Taxonomy,
  RuleId.ToolingModules,
  RuleId.UiFeatures,
  RuleId.UiFolders,
] as const;

/**
 * Defines the subjects a checked-in rule governs, which {@link ReminderSubjects} lists in the order
 * their reminders are written.
 */
export const ReminderSubject = Object.freeze({
  Eslint: 'eslint',
  IntegrationBranch: 'integration-branch',
  PrDescriptions: 'pr-descriptions',
  Questions: 'questions',
  SingleVersion: 'single-version',
  Testing: 'testing',
  ToolSelection: 'tool-selection',
  TrialMerge: 'trial-merge',
  Verification: 'verification',
  WorkAttribution: 'work-attribution',
} as const);

export type ReminderSubject = (typeof ReminderSubject)[keyof typeof ReminderSubject];

export const ReminderSubjects = [
  ReminderSubject.Testing,
  ReminderSubject.Eslint,
  ReminderSubject.PrDescriptions,
  ReminderSubject.WorkAttribution,
  ReminderSubject.TrialMerge,
  ReminderSubject.IntegrationBranch,
  ReminderSubject.Verification,
  ReminderSubject.ToolSelection,
  ReminderSubject.SingleVersion,
  ReminderSubject.Questions,
] as const;

/**
 * Defines the rule each subject's reminder sends the agent to read.
 *
 * The reminder hands over the library file, the source whether or not the rule attaches on read,
 * because the reminder exists for the moments auto-attach cannot cover: a pull request opened
 * through the GitHub MCP server or `gh`, an eslint-disable typed into content, a manifest edit.
 */
export const ReminderRuleIds = {
  [ReminderSubject.Eslint]: RuleId.EslintDisables,
  [ReminderSubject.IntegrationBranch]: RuleId.IntegrationBranch,
  [ReminderSubject.PrDescriptions]: RuleId.PrDescriptions,
  [ReminderSubject.Questions]: RuleId.QuestionsToTheDeveloper,
  [ReminderSubject.SingleVersion]: RuleId.SingleVersionPolicy,
  [ReminderSubject.Testing]: RuleId.SpecStructure,
  [ReminderSubject.ToolSelection]: RuleId.ToolSelection,
  [ReminderSubject.TrialMerge]: RuleId.TrialMerge,
  [ReminderSubject.Verification]: RuleId.VerificationCommands,
  [ReminderSubject.WorkAttribution]: RuleId.WorkAttribution,
} as const satisfies Record<ReminderSubject, string>;

/**
 * Defines the two corpora the parity checker and the mirror generator run over.
 *
 * The `committed` corpus is every rule-tree file without the `.local.` marker, and the `local`
 * corpus is every file with it. A local stem keeps the marker, so path arithmetic over it lands on
 * the marked path in every tree, and every such path is gitignored by the same pattern.
 */
export const RuleCorpus = Object.freeze({ Committed: 'committed', Local: 'local' } as const);

export type RuleCorpus = (typeof RuleCorpus)[keyof typeof RuleCorpus];

export const RuleCorpora = Object.values(RuleCorpus);

/**
 * Defines the glob matching every file, which an always-on rule's Copilot counterpart declares.
 *
 * Claude Code expresses always-on by declaring no `paths` at all, and loads such a rule at launch.
 * Copilot has no equivalent tier, so the nearest it can say is that the instruction applies to
 * every file, which is why the two counterparts of an always-on rule differ here by design.
 */
export const UniversalGlob = '**/*';

/**
 * Defines the five operations a rule may load on, which {@link RuleOperations} lists in the order
 * the frontmatter lists them.
 *
 * Every rule names its operations, and nothing is inferred from an absent key: a rule that loads on
 * none, as a lens does, declares an empty list. The operations are:
 *
 * 1. **`read`**: attaches the rule when a matching file is read, through its symlink in the index
 * 2. **`write`**: hands the agent the library path when a matching file is written, through the
 *    write-scope reminder
 * 3. **`create`**: does the same but only where the file does not exist yet, which the reminder
 *    decides by looking
 * 4. **`plan`**: loads the rule when a session starts a design document, in the core group on every
 *    document or in a surface group where the document names that surface
 * 5. **`fence`**: attaches a rule to a code block in a markdown page outside the rule trees, where
 *    the block's language names a file type the rule's `paths` match
 *
 * The `create` operation is a narrowing of `write` rather than a sibling of it: a rule naming
 * `create` and not `write` attaches when a matching file is created and stays silent on every later
 * edit, which is what a placement or naming rule wants and what a rule about a file's contents does
 * not. The `plan` operation is independent of both: it concerns no file, so it is the one operation
 * that selects a rule with no path, and a rule that binds the code as well names `write` beside it.
 */
export const RuleOperation = Object.freeze({
  Create: 'create',
  Fence: 'fence',
  Plan: 'plan',
  Read: 'read',
  Write: 'write',
} as const);

export type RuleOperation = (typeof RuleOperation)[keyof typeof RuleOperation];

export const RuleOperations = [
  RuleOperation.Read,
  RuleOperation.Write,
  RuleOperation.Create,
  RuleOperation.Plan,
  RuleOperation.Fence,
] as const;

/**
 * Defines the reviews that may apply a rule, in the order the frontmatter lists them.
 *
 * The `claude` reviewer puts the rule in the bundle Claude's review reads, and `copilot` leaves its
 * mirror visible to Copilot's code review. Copilot's review loads every visible mirror whose
 * `applyTo` matches the diff into one prompt under a fixed token cap and fails the run when they
 * overflow it, so a rule names `copilot` deliberately.
 */
export const RuleReviewer = Object.freeze({ Claude: 'claude', Copilot: 'copilot' } as const);

export type RuleReviewer = (typeof RuleReviewer)[keyof typeof RuleReviewer];

export const RuleReviewers = Object.values(RuleReviewer);

/**
 * Defines the kinds of changed file a rule's review entry may name in `on`, as the files a review
 * applies the rule to.
 */
export const ReviewedFileKind = Object.freeze({
  Production: 'production',
  Tests: 'tests',
} as const);

export type ReviewedFileKind = (typeof ReviewedFileKind)[keyof typeof ReviewedFileKind];

export const ReviewedFileKinds = Object.values(ReviewedFileKind);

/**
 * Defines how a rule is enforced, as its `enforcement` declares it: how much of the rule the
 * checkers its `enforced-by` names decide, or that a model pass over the diff applies it after the
 * write. The write gate never holds a write on a rule whose checkers decide every case of it, nor
 * on one a model pass applies.
 *
 * A review cannot catch what a check already blocks, so a rule whose checkers decide every case
 * leaves no judgment for a review to apply, while one whose checkers decide some of it may still
 * name the reviews that judge the rest.
 */
export const RuleEnforcement = Object.freeze({
  Complete: 'complete',
  Diff: 'diff',
  Partial: 'partial',
} as const);

export type RuleEnforcement = (typeof RuleEnforcement)[keyof typeof RuleEnforcement];

export const RuleEnforcements = Object.values(RuleEnforcement);

/**
 * Defines the kinds of entry a rule header's `enforcement` list holds, each naming one way the rule
 * is enforced.
 */
export const RuleEnforcementEntryType = Object.freeze({
  Hold: 'hold',
  Model: 'model',
  Review: 'review',
  Tool: 'tool',
} as const);

export type RuleEnforcementEntryType =
  (typeof RuleEnforcementEntryType)[keyof typeof RuleEnforcementEntryType];

/**
 * Defines how strongly a rule header's hold entry holds a write the rule governs.
 */
export const RuleHoldSeverity = Object.freeze({ Block: 'block', Warn: 'warn' } as const);

export type RuleHoldSeverity = (typeof RuleHoldSeverity)[keyof typeof RuleHoldSeverity];

/**
 * Defines the acts a rule header's selection names as loading the rule.
 */
export const RuleAct = Object.freeze({
  DesignDocument: 'design-document',
  Fence: RuleOperation.Fence,
  Plan: RuleOperation.Plan,
  Read: RuleOperation.Read,
} as const);

export type RuleAct = (typeof RuleAct)[keyof typeof RuleAct];

/**
 * Defines what a rule's `governs` may declare it is about instead of what a committed file holds.
 *
 * A rule about how a session works governs no file a review reads, so it is applied by no review
 * unless its `paths` name the committed files it also governs.
 */
export const RuleGovernedSubject = Object.freeze({ Session: 'session' } as const);

export type RuleGovernedSubject = (typeof RuleGovernedSubject)[keyof typeof RuleGovernedSubject];

export const RuleGovernedSubjects = Object.values(RuleGovernedSubject);

/**
 * Defines the scopes a rule's `scope` may declare, each naming a kind of text that some code treats
 * as a set of rules.
 *
 * A rule declares a scope when it governs that kind of text, wherever its `paths` reach, so the
 * code that handles the kind selects its rules by what they declare instead of by a list of their
 * stems. An edit to a script that changes no code construct is held on the rules declaring a scope
 * for each kind of text it does change, in place of every rule the file's path selects: `jsdoc` for
 * a JSDoc block, `comment` for any other comment, and `string` for a string literal.
 */
export const RuleScope = Object.freeze({
  Comment: 'comment',
  Jsdoc: 'jsdoc',
  String: 'string',
} as const);

export type RuleScope = (typeof RuleScope)[keyof typeof RuleScope];

export const RuleScopes = Object.values(RuleScope);

/**
 * Defines the units of a design document a rule declaring `plan` can bind, which
 * {@link DesignUnits} lists.
 */
export const DesignUnit = Object.freeze({
  CodeBlock: 'code-block',
  Prose: 'prose',
  Table: 'table',
  Tree: 'tree',
} as const);

export type DesignUnit = (typeof DesignUnit)[keyof typeof DesignUnit];

/**
 * Defines the closed set of values a rule's `design-units` may list.
 */
export const DesignUnits = Object.values(DesignUnit);

/**
 * Defines the programming-language families a rule's globs and a design document's code blocks are
 * compared by.
 */
export const ProgrammingFamily = Object.freeze({
  Go: 'go',
  Javascript: 'javascript',
  Python: 'python',
  Rust: 'rust',
  Shell: 'shell',
} as const);

export type ProgrammingFamily = (typeof ProgrammingFamily)[keyof typeof ProgrammingFamily];

/**
 * Defines the file extensions each programming family is written in.
 *
 * The extensions of one family are one language, so a `.mts` file and a `ts` code block are written
 * in the same one.
 */
export const ProgrammingFamilyExtensions = {
  [ProgrammingFamily.Go]: ['go'],
  [ProgrammingFamily.Javascript]: [...TypeScriptExtensions, ...JavaScriptExtensions],
  [ProgrammingFamily.Python]: ['py'],
  [ProgrammingFamily.Rust]: ['rs'],
  [ProgrammingFamily.Shell]: ['sh'],
} as const satisfies Record<ProgrammingFamily, readonly string[]>;

/**
 * Defines the kinds of act a rule's `select.triggers` entry may name as loading the rule.
 *
 * The kinds mirror the Claude Code hook surfaces a rule could load at.
 */
export const RuleTriggerKind = Object.freeze({
  Agent: 'agent',
  Bash: 'bash',
  Mcp: 'mcp',
  Skill: 'skill',
  Tool: 'tool',
} as const);

export type RuleTriggerKind = (typeof RuleTriggerKind)[keyof typeof RuleTriggerKind];

export const RuleTriggerKinds = Object.values(RuleTriggerKind);

/**
 * Defines the scopes whose text is prose, so that a rule declaring any of them is prose-scoped.
 */
export const ProseScopes = [
  RuleScope.Comment,
  RuleScope.Jsdoc,
] as const satisfies readonly RuleScope[];

/**
 * Defines a {@link RuleScope} whose text is prose.
 */
export type ProseScope = (typeof ProseScopes)[number];

/**
 * Defines, for each {@link RuleScope}, whether the text it names is prose.
 */
export const NamesProse = {
  [RuleScope.Comment]: true,
  [RuleScope.Jsdoc]: true,
  [RuleScope.String]: false,
} as const satisfies Record<Exclude<RuleScope, ProseScope>, false> & Record<ProseScope, true>;

/**
 * Defines the most lines and characters a change may touch and still count as a small edit.
 */
export const SmallEditLimits = Object.freeze({ characters: 700, lines: 10 } as const);

/**
 * Defines the most bytes of generated Copilot mirrors that may apply to one tracked path.
 *
 * The figure is not Copilot's own limit: it is a measured set of mirrors that reviews pass with,
 * plus headroom, and it is the value to tune where reviews begin to overflow.
 */
export const CopilotMirrorCeilingBytes = 430_000;

/**
 * Defines the surface groups of the plan tier, in the order they are reported.
 *
 * A design that touches none of these surfaces needs none of their rules, so the tier loads a group
 * only once the document names its surface, by a path, a workspace or a route file.
 */
export const PlanSurface = Object.freeze({
  Api: 'api',
  Components: 'components',
  Routes: 'routes',
} as const);

export type PlanSurface = (typeof PlanSurface)[keyof typeof PlanSurface];

export const PlanSurfaces: readonly PlanSurface[] = Object.values(PlanSurface);

/**
 * Defines the library stem prefixes each surface group's rules sit under.
 *
 * A rule naming `plan` under none of these prefixes is in the core group, which binds a design in
 * any workspace.
 */
export const PlanSurfaceDirectories = {
  [PlanSurface.Api]: ['code-quality/nestjs/'],
  [PlanSurface.Components]: ['code-quality/react/', 'ui/components/', 'ui/design/url-state'],
  [PlanSurface.Routes]: ['code-quality/react-router/'],
} as const satisfies Record<PlanSurface, readonly string[]>;

/**
 * Defines the name that stands for the main thread in a rule's `audience`, where a hook payload
 * carries no `agent_type`.
 */
export const MainContextName = 'main';

/**
 * Defines the contexts a rule about comments, JSDoc blocks or documentation prose names as its
 * `audience`: the main thread and the agents that write prose, which `rules:check` requires of
 * every rule scoped to `jsdoc` or `comment`.
 */
export const ProseAudience = [
  MainContextName,
  AgentId.ProseWriter,
  AgentId.ReferencesSweeper,
  AgentId.RulesCondenser,
  AgentId.CommentJudge,
  AgentId.JsdocRewriter,
  AgentId.ProseRewriter,
] as const;

/**
 * Defines the subagent types Claude Code supplies itself, which a rule's `audience` or an `agent`
 * trigger may name although no definition file under `.claude/agents/` exists for them.
 */
export const BuiltInAgentType = Object.freeze({
  Claude: 'claude',
  ClaudeCodeGuide: 'claude-code-guide',
  Explore: 'Explore',
  GeneralPurpose: 'general-purpose',
  Plan: 'Plan',
  StatuslineSetup: 'statusline-setup',
  WebFetch: 'web-fetch',
} as const);

export type BuiltInAgentType = (typeof BuiltInAgentType)[keyof typeof BuiltInAgentType];

export const BuiltInAgentTypes = [
  BuiltInAgentType.Explore,
  BuiltInAgentType.Plan,
  BuiltInAgentType.Claude,
  BuiltInAgentType.ClaudeCodeGuide,
  BuiltInAgentType.GeneralPurpose,
  BuiltInAgentType.StatuslineSetup,
  BuiltInAgentType.WebFetch,
] as const;

/**
 * Defines the frontmatter keys the rule-file model reads, in the flat form and the nested form.
 *
 * Claude Code reads `paths` and Copilot reads `applyTo`, so a library rule declares the first and
 * its mirror the second. The `excludeAgent` key is the one Copilot's review and cloud agent honour
 * to hide a mirror from either.
 */
export const RuleFrontMatterKey = Object.freeze({
  Anticipates: 'anticipates',
  AppliesWhen: 'applies-when',
  ApplyTo: 'applyTo',
  Audience: 'audience',
  Binds: 'binds',
  Classifications: 'classifications',
  Content: 'content',
  Description: 'description',
  DesignUnits: 'design-units',
  EnforcedBy: 'enforced-by',
  Enforcement: 'enforcement',
  ExcludeAgent: 'excludeAgent',
  ExcludePaths: 'excludePaths',
  Governs: 'governs',
  GroundedIn: 'grounded-in',
  On: 'on',
  Operations: 'operations',
  Paths: 'paths',
  Review: 'review',
  Reviewers: 'reviewers',
  Scope: 'scope',
  Select: 'select',
  Severity: 'severity',
  Sources: 'sources',
  Triggers: 'triggers',
} as const);

export type RuleFrontMatterKey = (typeof RuleFrontMatterKey)[keyof typeof RuleFrontMatterKey];

export const RuleFrontMatterKeys = Object.values(RuleFrontMatterKey);

/**
 * Defines where in a rule's frontmatter a key sits: nested under `review`, or at the top level.
 */
export const RuleKeyPlacement = Object.freeze({ Review: 'review', Top: 'top' } as const);

export type RuleKeyPlacement = (typeof RuleKeyPlacement)[keyof typeof RuleKeyPlacement];

/**
 * Defines, for every frontmatter key, whether it sits at the top level of a rule's frontmatter or
 * among the review keys.
 */
export const RuleFrontMatterKeyPlacement = {
  [RuleFrontMatterKey.Anticipates]: RuleKeyPlacement.Top,
  [RuleFrontMatterKey.AppliesWhen]: RuleKeyPlacement.Top,
  [RuleFrontMatterKey.ApplyTo]: RuleKeyPlacement.Top,
  [RuleFrontMatterKey.Audience]: RuleKeyPlacement.Top,
  [RuleFrontMatterKey.Binds]: RuleKeyPlacement.Top,
  [RuleFrontMatterKey.Classifications]: RuleKeyPlacement.Review,
  [RuleFrontMatterKey.Content]: RuleKeyPlacement.Top,
  [RuleFrontMatterKey.Description]: RuleKeyPlacement.Top,
  [RuleFrontMatterKey.DesignUnits]: RuleKeyPlacement.Top,
  [RuleFrontMatterKey.EnforcedBy]: RuleKeyPlacement.Top,
  [RuleFrontMatterKey.Enforcement]: RuleKeyPlacement.Top,
  [RuleFrontMatterKey.ExcludeAgent]: RuleKeyPlacement.Top,
  [RuleFrontMatterKey.ExcludePaths]: RuleKeyPlacement.Top,
  [RuleFrontMatterKey.Governs]: RuleKeyPlacement.Top,
  [RuleFrontMatterKey.GroundedIn]: RuleKeyPlacement.Review,
  [RuleFrontMatterKey.On]: RuleKeyPlacement.Review,
  [RuleFrontMatterKey.Operations]: RuleKeyPlacement.Top,
  [RuleFrontMatterKey.Paths]: RuleKeyPlacement.Top,
  [RuleFrontMatterKey.Review]: RuleKeyPlacement.Top,
  [RuleFrontMatterKey.Reviewers]: RuleKeyPlacement.Review,
  [RuleFrontMatterKey.Scope]: RuleKeyPlacement.Top,
  [RuleFrontMatterKey.Select]: RuleKeyPlacement.Top,
  [RuleFrontMatterKey.Severity]: RuleKeyPlacement.Review,
  [RuleFrontMatterKey.Sources]: RuleKeyPlacement.Top,
  [RuleFrontMatterKey.Triggers]: RuleKeyPlacement.Top,
} as const satisfies Record<RuleFrontMatterKey, RuleKeyPlacement>;

/**
 * Defines the frontmatter keys the flat form declares and the nested form replaces.
 */
export const FlatRuleKeys = [
  RuleFrontMatterKey.Anticipates,
  RuleFrontMatterKey.AppliesWhen,
  RuleFrontMatterKey.Audience,
  RuleFrontMatterKey.Content,
  RuleFrontMatterKey.DesignUnits,
  RuleFrontMatterKey.EnforcedBy,
  RuleFrontMatterKey.Enforcement,
  RuleFrontMatterKey.ExcludePaths,
  RuleFrontMatterKey.Governs,
  RuleFrontMatterKey.Operations,
  RuleFrontMatterKey.Review,
  RuleFrontMatterKey.Scope,
  RuleFrontMatterKey.Triggers,
] as const satisfies readonly RuleFrontMatterKey[];

/**
 * Defines a frontmatter key of the flat form that the nested form replaces.
 */
export type FlatRuleKey = (typeof FlatRuleKeys)[number];

/**
 * Defines, for each flat frontmatter key, what a committed rule writes in its place, as the refusal
 * of the flat key names it.
 */
export const FlatRuleKeyReplacements = {
  [RuleFrontMatterKey.Anticipates]: '"select.anticipates"',
  [RuleFrontMatterKey.AppliesWhen]: 'the "when" of a "hold" entry whose "severity" is "warn"',
  [RuleFrontMatterKey.Audience]: '"binds.contexts"',
  [RuleFrontMatterKey.Content]: '"select.content"',
  [RuleFrontMatterKey.DesignUnits]: '"select.design-units"',
  [RuleFrontMatterKey.EnforcedBy]: 'the "by" of a "tool" entry in "enforcement"',
  [RuleFrontMatterKey.Enforcement]:
    'the "covers" of a "tool" entry, or a "model" entry, in the "enforcement" list',
  [RuleFrontMatterKey.ExcludePaths]: '"select.exclude"',
  [RuleFrontMatterKey.Governs]: 'nothing, since a rule with no "paths" governs the session',
  [RuleFrontMatterKey.Operations]: '"select.acts" and a "hold" entry in "enforcement"',
  [RuleFrontMatterKey.Review]: 'a "review" entry in "enforcement"',
  [RuleFrontMatterKey.Scope]: '"select.text"',
  [RuleFrontMatterKey.Triggers]: '"select.triggers"',
} as const satisfies Record<FlatRuleKey, string>;

/**
 * Defines a frontmatter key a message can name in either form: a flat key, or `paths`, which both
 * forms share.
 */
export type NamedRuleKey = FlatRuleKey | typeof RuleFrontMatterKey.Paths;

/**
 * Defines, for each {@link NamedRuleKey}, the name it carries in the nested form, as a message
 * names it.
 */
export const NestedRuleKeyNames = {
  [RuleFrontMatterKey.Anticipates]: 'select.anticipates',
  [RuleFrontMatterKey.AppliesWhen]: 'enforcement[hold].when',
  [RuleFrontMatterKey.Audience]: 'binds.contexts',
  [RuleFrontMatterKey.Content]: 'select.content',
  [RuleFrontMatterKey.DesignUnits]: 'select.design-units',
  [RuleFrontMatterKey.EnforcedBy]: 'enforcement[tool].by',
  [RuleFrontMatterKey.Enforcement]: 'enforcement[tool].covers',
  [RuleFrontMatterKey.ExcludePaths]: 'select.exclude',
  [RuleFrontMatterKey.Governs]: 'paths',
  [RuleFrontMatterKey.Operations]: 'select.acts',
  [RuleFrontMatterKey.Paths]: 'paths',
  [RuleFrontMatterKey.Review]: 'enforcement[review].reviewers',
  [RuleFrontMatterKey.Scope]: 'select.text',
  [RuleFrontMatterKey.Triggers]: 'select.triggers',
} as const satisfies Record<NamedRuleKey, string>;

/**
 * Defines the keys a band in a rule's `severity` list declares.
 */
export const RuleSeverityBandKey = Object.freeze({
  Max: 'max',
  Min: 'min',
  When: 'when',
} as const);

export type RuleSeverityBandKey = (typeof RuleSeverityBandKey)[keyof typeof RuleSeverityBandKey];

/**
 * Defines the values a mirror's `excludeAgent` may carry, each naming the Copilot feature that does
 * not read the mirror.
 */
export const RuleExcludeAgent = Object.freeze({
  CloudAgent: 'cloud-agent',
  CodeReview: 'code-review',
} as const);

export type RuleExcludeAgent = (typeof RuleExcludeAgent)[keyof typeof RuleExcludeAgent];

/**
 * Defines the prefix an `enforced-by` entry carries where it names an ESLint rule by its id.
 */
export const LintEnforcerPrefix = 'eslint:';

/**
 * Defines the checkers an `enforced-by` entry may name that are neither an ESLint rule nor a script
 * a manifest declares.
 *
 * The `constraints` checker is Yarn's own command rather than a script, CSpell runs through the
 * check runner's cell rather than a script named for it, and `reportUnusedDisableDirectives` is an
 * ESLint option rather than a rule.
 */
export const RuleToolEnforcer = Object.freeze({
  Constraints: 'constraints',
  Cspell: 'cspell',
  ReportUnusedDisableDirectives: 'reportUnusedDisableDirectives',
} as const);

export type RuleToolEnforcer = (typeof RuleToolEnforcer)[keyof typeof RuleToolEnforcer];

export const RuleToolEnforcers = Object.values(RuleToolEnforcer);

/**
 * Defines the one counterpart each library rule's parity comment names.
 *
 * The library and mirror bodies are compared byte for byte, so a comment naming both counterparts
 * would restate a relationship the build cannot let drift. The wiki body is deliberately not
 * compared, which makes the pointer toward it the one carrying information.
 *
 * The model reads the comment to find the page that argues the rule, which can sit at another stem
 * than the rule's own. Each costs context, because the rule tree loads into every session and a
 * second comment per file would add about 1,000 tokens to the heaviest turn.
 */
export const ParityCounterpart = { rules: 'wiki' } as const satisfies Partial<
  Record<RuleTreeKey, RuleTreeKey>
>;

/**
 * Defines the library directory holding the review lenses, membership of which is what makes a file
 * one.
 *
 * Genre is positional so that `operations:` carries the operation axis alone. A rule can then
 * declare that it reaches reviews and nothing else without also declaring itself a lens that
 * carries no argument and no wiki page, which is what `workflow/code-review.md` needs.
 */
export const ReviewFocusStem = 'review-focus';

/**
 * Defines the corpora of rules a pull request review hands its reviewers, each planned into chunks
 * of its own.
 */
export const ReviewCorpusKind = Object.freeze({
  Focus: 'focus',
  Grounded: 'grounded',
  Rules: 'rules',
} as const);

export type ReviewCorpusKind = (typeof ReviewCorpusKind)[keyof typeof ReviewCorpusKind];

export const ReviewCorpusKinds = Object.values(ReviewCorpusKind);

/**
 * Defines the ceilings a review corpus plan can pass, each naming what the plan is refused for.
 */
export const ReviewCorpusExcessKind = Object.freeze({
  Diff: 'diff',
  Readers: 'readers',
} as const);

export type ReviewCorpusExcessKind =
  (typeof ReviewCorpusExcessKind)[keyof typeof ReviewCorpusExcessKind];

/**
 * Defines the byte budgets a review corpus is planned under.
 *
 * One reviewer agent handed a large corpus does not read all of it, and leaves rules unapplied, so
 * a corpus past what one reader is handed is split between a lead reader and slice readers.
 */
export const ReviewCorpusBudgets = Object.freeze({
  /**
   * The bytes one token of a chunk costs, as measured on a chunk the Read tool delivers.
   */
  bytesPerToken: 2.4,
  /**
   * The most bytes a chunk holds, unless one rule alone exceeds it.
   *
   * Claude Code shows a tool result inline only up to a cap it does not publish, and persists a
   * larger result to a file. The cap was measured near 30,000 bytes, with 30,458 bytes persisted
   * against 29,751, 29,368 and 29,047 shown inline, and the budget sits below it.
   */
  chunkBytes: 26_000,
  /**
   * The bytes a chunk's own heading line counts toward its budget.
   */
  chunkHeadingBytes: 40,
  /**
   * The most bytes of rule bodies, diff and lens text together the first reader of a rules corpus
   * holds, the lead and the tests reader alike: a corpus past it is sliced, and a diff that leaves
   * the lead no room beside the code-review rule and its lenses is refused before launch.
   *
   * A reader is recorded compacting once its chunks and diff pass about 590,000 bytes. The budget
   * sits about a quarter under that, a margin for the context a reader spends before its first
   * chunk, rather than a point measured on its own.
   */
  leadBytes: 450_000,
  /**
   * The most bytes of diff a focus or a rules corpus may be planned against; a rules corpus is held
   * further to the room its lead's budget leaves.
   */
  maxDiffBytes: 450_000,
  /**
   * The most review passes one pull request is given.
   *
   * The cap stops a very large pull request from spawning review passes without bound, and the
   * review body names what is left after the last pass.
   */
  maxPasses: 3,
  /**
   * The most readers one review's rules plans may list between them, the lead readers and the test
   * reviewer's included.
   */
  maxReaders: 6,
  /**
   * The bytes each rule counts toward a chunk beyond its body and its heading.
   */
  perRuleEnvelopeBytes: 4,
  /**
   * The most bytes a slice reader holds in all: its slice of rule bodies, the diff it carries and
   * what it reads beside its slice.
   *
   * A slice reader handed more than this compacts its context before it finishes the review.
   */
  sliceReaderBytes: 590_000,
  /**
   * The readers the test reviewer takes out of {@link ReviewCorpusBudgets.maxReaders}.
   */
  testReviewerReaders: 2,
} as const);

/**
 * Defines the name of the reader a review corpus goes to whole, which also leads a sliced corpus,
 * in every plan but one written for the test reviewer.
 */
export const ReviewCorpusLeadReader = 'lead';

/**
 * Defines the name a plan written for the test reviewer gives its first reader in place of
 * {@link ReviewCorpusLeadReader}.
 */
export const ReviewCorpusTestsReader = 'tests';

/**
 * Defines the prefix of a slice reader's name, which the slice's number follows, in every plan but
 * one written for the test reviewer.
 */
export const ReviewCorpusSlicePrefix = 'slice-';

/**
 * Defines the prefix a plan written for the test reviewer gives a slice reader's name in place of
 * {@link ReviewCorpusSlicePrefix}.
 */
export const ReviewCorpusTestsSlicePrefix = 'tests-slice-';

/**
 * Defines the suffix a corpus's name takes in the name of its plan file.
 */
export const ReviewCorpusPlanFileSuffix = '-plan.json';

/**
 * Defines the stem of the convention-reading part of the code-review rule.
 */
export const ReviewCorpusConventionStem = 'workflow/code-review/review-findings';

/**
 * Defines the label a review corpus prints beside a local rule's path.
 */
export const LocalRuleLabel = 'local rule, uncommitted';

/**
 * Defines the file names in a rule tree that navigate a folder rather than state a rule, so no
 * reader counts one as a rule or resolves a lens grounded in one.
 */
export const NavigationPages: ReadonlySet<string> = new Set(['index.md', 'README.md']);

/**
 * Defines the genres of library rule: a review lens, which sits under {@link ReviewFocusStem}, and
 * an ordinary rule.
 */
export const RuleGenre = Object.freeze({ Lens: 'lens', Rule: 'rule' } as const);

export type RuleGenre = (typeof RuleGenre)[keyof typeof RuleGenre];

export const RuleGenres = Object.values(RuleGenre);

/**
 * Defines the forms a frontmatter value takes as the parity checker reads it: absent, a list, a
 * scalar, or unreadable.
 */
export const DeclaredKind = Object.freeze({
  Absent: 'absent',
  List: 'list',
  Scalar: 'scalar',
  Unreadable: 'unreadable',
} as const);

export type DeclaredKind = (typeof DeclaredKind)[keyof typeof DeclaredKind];

/**
 * Defines the forms a rule's `severity` takes: absent, a single rung, or a list of bands.
 */
export const SeverityKind = Object.freeze({
  Absent: 'absent',
  Bands: 'bands',
  Rung: 'rung',
} as const);

export type SeverityKind = (typeof SeverityKind)[keyof typeof SeverityKind];

/**
 * Defines the forms a rule's `review` key takes: absent, the legacy top-level list that local rules
 * keep, or the nested object a committed rule uses.
 */
export const RuleReviewShape = Object.freeze({
  Absent: 'absent',
  Legacy: 'legacy',
  Nested: 'nested',
} as const);

export type RuleReviewShape = (typeof RuleReviewShape)[keyof typeof RuleReviewShape];

export const RegionAgent = Object.freeze({ Claude: 'claude' } as const);

export type RegionAgent = (typeof RegionAgent)[keyof typeof RegionAgent];

/**
 * Defines the rule tree each agent reads, keyed by the name an agent-only region carries.
 *
 * A region marked `only: claude` sits in the library, which is the tree Claude Code reads through
 * the index, and its lines are dropped when the Copilot mirror is generated. One file can therefore
 * carry a paragraph about a hook the other harness does not have, beside shared text that is still
 * held byte for byte. Copilot is deliberately absent: its tree is generated, so a paragraph only
 * Copilot could act on has nowhere to be written.
 */
export const RegionAgents = {
  [RegionAgent.Claude]: 'rules',
} as const satisfies Readonly<Record<RegionAgent, RuleTreeKey>>;

/**
 * Defines the explicit key of every committed rule whose key is not the one its stem's shortest
 * unique suffix gives, by the stem of the rule.
 */
export const RuleIdKeys = Object.freeze({
  'code-quality/code-organization/modularization': 'Modularization',
  'code-quality/error-handling/surfacing': 'ErrorSurfacing',
  'code-quality/guardrails/eslint': 'EslintDisables',
  'code-quality/react-router/error-boundaries': 'ErrorBoundaries',
  'code-quality/react/composition': 'ReactComposition',
  'code-quality/react/decomposition': 'ReactDecomposition',
  'code-quality/style/commenting/comments': 'Comments',
  'code-quality/style/commenting/jsdoc/applications/classes': 'JsdocClasses',
  'code-quality/style/commenting/jsdoc/applications/components': 'JsdocComponents',
  'code-quality/style/commenting/jsdoc/applications/file': 'JsdocFile',
  'code-quality/style/commenting/jsdoc/applications/functions': 'JsdocFunctions',
  'code-quality/style/commenting/jsdoc/applications/record-types': 'JsdocRecordTypes',
  'code-quality/style/commenting/jsdoc/applications/script': 'JsdocScript',
  'code-quality/style/commenting/jsdoc/applications/types': 'JsdocTypes',
  'code-quality/style/commenting/jsdoc/applications/values': 'JsdocValues',
  'code-quality/style/commenting/jsdoc/extraction/class-lists': 'JsdocExtractionClassLists',
  'code-quality/style/commenting/jsdoc/extraction/components': 'JsdocExtractionComponents',
  'code-quality/style/commenting/jsdoc/extraction/functions': 'JsdocExtractionFunctions',
  'code-quality/style/commenting/jsdoc/extraction/values': 'JsdocExtractionValues',
  'code-quality/style/commenting/stylesheets/applications': 'StylesheetCommentApplications',
  'code-quality/style/commenting/stylesheets/content': 'StylesheetCommentContent',
  'code-quality/style/commenting/stylesheets/extraction': 'StylesheetCommentExtraction',
  'code-quality/style/commenting/stylesheets/format': 'StylesheetCommentFormat',
  'monorepo/guardrails/eslint': 'EslintGuardrails',
  'monorepo/guardrails/prettier': 'PrettierConfiguration',
  'monorepo/structure/apps/frontend/parity': 'FrontendParity',
  'monorepo/structure/manifests': 'WorkspaceManifests',
  'monorepo/structure/packages/tooling/modules': 'ToolingModules',
  'monorepo/structure/testing': 'WorkspaceTesting',
  'monorepo/structure/typescript': 'TypescriptConfig',
  'monorepo/structure/ui-workspaces/features': 'UiFeatures',
  'monorepo/structure/ui-workspaces/folders': 'UiFolders',
  'review-focus/codebase-design': 'CodebaseDesignLens',
  'review-focus/component-design': 'ComponentDesignLens',
  'review-focus/dependency-edges': 'DependencyEdgesLens',
  'review-focus/documentation-placement': 'DocumentationPlacementLens',
  'review-focus/error-handling': 'ErrorHandlingLens',
  'review-focus/hook-design': 'HookDesignLens',
  'review-focus/modularization': 'ModularizationLens',
  'review-focus/performance': 'PerformanceLens',
  'review-focus/react-19-form-flows': 'React19FormFlowsLens',
  'review-focus/simplicity': 'SimplicityLens',
  'review-focus/tests': 'TestsLens',
  'review-focus/typescript': 'TypescriptLens',
  'ui/components/graduation': 'ComponentGraduation',
  'ui/components/layout': 'ComponentLayout',
  'ui/components/placement': 'ComponentPlacement',
  'ui/components/replacement': 'ComponentReplacement',
} as const);

export const PathToken = Object.freeze({
  FolderGroup: 'folder-group',
  FrontendWorkspace: 'frontend-workspace',
  GeneratedFile: 'generated-file',
  Javascript: 'javascript',
  JsTs: 'js-ts',
  ReactRouterApp: 'react-router-app',
  ReactWorkspace: 'react-workspace',
  ServiceWorkspace: 'service-workspace',
  SpecFile: 'spec-file',
  Stylesheet: 'stylesheet',
  ToolingWorkspace: 'tooling-workspace',
  Typescript: 'typescript',
  TypescriptNonJsx: 'typescript-non-jsx',
  UiWorkspace: 'ui-workspace',
  Yaml: 'yaml',
} as const);

export type PathToken = (typeof PathToken)[keyof typeof PathToken];

/**
 * Defines the sets a rule's `paths`, `anticipates` and `excludePaths` may name by token, each
 * written `<name>` inside a glob, so that `'src/*.<typescript>'` stands for `'src/*.ts'`,
 * `'src/*.tsx'`, `'src/*.mts'` and `'src/*.cts'`. A member may be an extension, a directory or a
 * whole glob.
 *
 * Claude Code reads the `paths` of a rule that attaches on read from the library file as written,
 * through its index symlink, and expands nothing, so only a rule that never attaches on read names
 * a token in `paths`.
 */
export const PathTokenExpansions = {
  [PathToken.FolderGroup]: FolderGroups,
  [PathToken.FrontendWorkspace]: [
    'apps/pantry-console',
    'packages/auth',
    'apps/kitchen',
    'apps/cookbook',
  ],
  [PathToken.GeneratedFile]: [
    `${Paths['rule-cards'].path}/**`,
    `${Paths.github.instructions.path}/**`,
    `${Paths.skills.path}/${RuleBundleSkillPrefix}*/**`,
  ],
  [PathToken.Javascript]: JavaScriptExtensions,
  [PathToken.JsTs]: [...TypeScriptExtensions, ...JavaScriptExtensions],
  [PathToken.ReactRouterApp]: ['apps/pantry-console', 'apps/kitchen', 'apps/cookbook'],
  [PathToken.ReactWorkspace]: [
    'apps/pantry-console',
    'packages/auth',
    'packages/cms',
    'apps/kitchen',
    'apps/cookbook',
    'ui',
  ],
  [PathToken.ServiceWorkspace]: ['packages/agents/scanner', 'services/api'],
  [PathToken.SpecFile]: ['**/*.test.*', '**/*.spec.*'],
  [PathToken.Stylesheet]: StylesheetExtensions,
  [PathToken.ToolingWorkspace]: [
    'tooling/agents',
    'tooling/cspell',
    'tooling/docs',
    'tooling/eslint',
    'tooling/github',
    'tooling/lib',
    'tooling/monorepo',
    'tooling/prettier',
    'tooling/scenario',
    'tooling/testing',
    'tooling/tsconfig',
  ],
  [PathToken.Typescript]: TypeScriptExtensions,
  [PathToken.TypescriptNonJsx]: ['ts', 'mts', 'cts'],
  [PathToken.UiWorkspace]: ['ui'],
  [PathToken.Yaml]: ['yaml', 'yml'],
} as const satisfies Readonly<Record<PathToken, readonly string[]>>;

/**
 * Defines, by rule, the tokened form a read-attached rule's literal `paths` must equal once
 * expanded.
 *
 * Claude Code expands nothing in a read-attached rule's `paths`, so such a rule spells its globs
 * out rather than naming a token.
 */
export const ReadAttachedPathSets = Object.freeze({
  [RuleId.ArchitectureServerFirst]: [
    'docs/engineering-journal/plans/**/*.md',
    'docs/engineering-journal/specs/**/*.md',
  ],
  [RuleId.DomainPlacement]: ['**/*.<js-ts>', '**/*.css', '**/*.json', '**/*.<yaml>', '**/*.sh'],
  [RuleId.WriteScope]: ['**/*.<js-ts>'],
} as const);
