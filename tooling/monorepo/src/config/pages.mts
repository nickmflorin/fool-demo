import { defineRegistry } from '@larder/node-lib/registry';

/**
 * Defines the identifier of every page a generator writes.
 */
export const GeneratedPageId = Object.freeze({
  CheckSchedule: 'check-schedule',
  CodebaseIndex: 'codebase-index',
  FeedbackRubric: 'feedback-rubric',
  HookOverrides: 'hook-overrides',
  Hooks: 'hooks',
  PluginsCli: 'plugins-cli',
  PluginsIndex: 'plugins-index',
  PrLandingAndMerging: 'pr-landing-and-merging',
  ReviewBands: 'review-bands',
  ReviewClassifications: 'review-classifications',
  ReviewFeedbackItem: 'review-feedback-item',
  ReviewFindingProperties: 'review-finding-properties',
  ReviewSeverity: 'review-severity',
  RootScripts: 'root-scripts',
  RuleScope: 'rule-scope',
  SkillsIndex: 'skills-index',
  SpellingScripts: 'spelling-scripts',
  ToolingLayers: 'tooling-layers',
  WorkspaceScripts: 'workspace-scripts',
} as const);

/**
 * Defines every page a generator writes, with the regions generated inside it, each keyed by what
 * the generator calls it and named as the region's opening marker names it.
 *
 * A page whose regions are empty is generated whole, so nothing on it is written by hand.
 */
export const GeneratedPages = defineRegistry(GeneratedPageId, [
  {
    command: 'yarn docs:check-schedule',
    id: GeneratedPageId.CheckSchedule,
    path: 'docs/wiki/reference/workflows/checks/schedule/index.md',
    regions: {
      checks: 'checks-and-triggers',
      defaults: 'trigger-defaults',
      scopes: 'command-scopes',
    },
  },
  {
    command: 'yarn docs:index',
    id: GeneratedPageId.CodebaseIndex,
    path: 'docs/wiki/reference/codebase-index.md',
    regions: {},
  },
  {
    command: 'yarn docs:feedback-rubric',
    id: GeneratedPageId.FeedbackRubric,
    path: 'tooling/agents/src/skills/pr-feedback/rubric.generated.md',
    regions: {},
  },
  {
    command: 'yarn docs:hook-overrides',
    id: GeneratedPageId.HookOverrides,
    path: 'docs/wiki/reference/ai/settings/hooks/overrides.md',
    regions: {},
  },
  {
    command: 'yarn docs:hooks',
    id: GeneratedPageId.Hooks,
    path: 'docs/wiki/reference/ai/settings/hooks/index.md',
    regions: { agentHooks: 'agent-hooks', registrations: 'registrations' },
  },
  {
    command: 'yarn docs:plugins-cli',
    id: GeneratedPageId.PluginsCli,
    path: 'docs/wiki/reference/ai/plugins/improve/cli.md',
    regions: {},
  },
  {
    command: 'yarn docs:plugins-index',
    id: GeneratedPageId.PluginsIndex,
    path: 'docs/wiki/reference/ai/plugins/index.md',
    regions: { plugins: 'plugins' },
  },
  {
    command: 'yarn docs:vocabulary',
    id: GeneratedPageId.PrLandingAndMerging,
    path: 'docs/wiki/reference/workflows/pull-requests/landing-and-merging.md',
    regions: { mergeHolds: 'merge-holds', watchEvents: 'watch-events' },
  },
  {
    command: 'yarn docs:vocabulary',
    id: GeneratedPageId.ReviewBands,
    path: 'docs/wiki/reference/workflows/pull-requests/vocabulary/bands-and-resolution.md',
    regions: { partyCaps: 'party-caps', severityFloors: 'severity-floors' },
  },
  {
    command: 'yarn docs:vocabulary',
    id: GeneratedPageId.ReviewClassifications,
    path: 'docs/wiki/reference/workflows/pull-requests/vocabulary/classifications.md',
    regions: { classificationTree: 'classification-tree' },
  },
  {
    command: 'yarn docs:vocabulary',
    id: GeneratedPageId.ReviewFeedbackItem,
    path: 'docs/wiki/reference/workflows/pull-requests/vocabulary/feedback-item.md',
    regions: { feedbackFields: 'feedback-fields', feedbackSourceKinds: 'feedback-source-kinds' },
  },
  {
    command: 'yarn docs:vocabulary',
    id: GeneratedPageId.ReviewFindingProperties,
    path: 'docs/wiki/reference/workflows/pull-requests/vocabulary/finding-properties.md',
    regions: {
      affectedParties: 'affected-parties',
      feedbackAuthorities: 'feedback-authorities',
      feedbackKinds: 'feedback-kinds',
      feedbackVerdicts: 'feedback-verdicts',
      impacts: 'impacts',
      likelihoods: 'likelihoods',
    },
  },
  {
    command: 'yarn docs:vocabulary',
    id: GeneratedPageId.ReviewSeverity,
    path: 'docs/wiki/reference/workflows/pull-requests/vocabulary/severity.md',
    regions: { severityLadder: 'severity-ladder' },
  },
  {
    command: 'yarn docs:inventories',
    id: GeneratedPageId.RootScripts,
    path: 'docs/wiki/reference/scripts/index.md',
    regions: { scriptsIndex: 'root-scripts-index' },
  },
  {
    command: 'yarn docs:inventories',
    id: GeneratedPageId.SpellingScripts,
    path: 'docs/wiki/reference/scripts/spelling.md',
    regions: { spellingScripts: 'root-spelling-scripts' },
  },
  {
    command: 'yarn docs:rule-scope',
    id: GeneratedPageId.RuleScope,
    path: 'docs/wiki/reference/ai/rule-scope.md',
    regions: {},
  },
  {
    command: 'yarn docs:skills-index',
    id: GeneratedPageId.SkillsIndex,
    path: 'docs/wiki/reference/ai/skills/index.md',
    regions: { committedSkills: 'committed-skills' },
  },
  {
    command: 'yarn docs:layers',
    id: GeneratedPageId.ToolingLayers,
    path: 'docs/wiki/reference/architecture/tooling-layers.md',
    regions: {},
  },
  {
    command: 'yarn docs:inventories',
    id: GeneratedPageId.WorkspaceScripts,
    path: 'docs/wiki/reference/monorepo/structure/scripts.md',
    regions: {
      rootVocabulary: 'root-vocabulary',
      sharedWorkspaceScripts: 'shared-workspace-scripts',
    },
  },
]);

export type GeneratedPageId = (typeof GeneratedPageId)[keyof typeof GeneratedPageId];
