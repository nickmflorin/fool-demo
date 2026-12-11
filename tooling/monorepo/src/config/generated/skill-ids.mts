/**
 * Defines the identifier of every committed skill on disk, each the name of its folder.
 *
 * The module is generated from the skill folders on disk by the monorepo workspace and held to them
 * by `yarn workspaces:check`, so a skill added or renamed there is a compile error at every
 * identifier written by hand until it is regenerated.
 */
export const SkillId = Object.freeze({
  AiAddingAgent: 'ai-adding-agent',
  AiAddingRule: 'ai-adding-rule',
  AiAddingSkill: 'ai-adding-skill',
  AiAuditingRules: 'ai-auditing-rules',
  AiModifyingRuleSkill: 'ai-modifying-rule-skill',
  AiSweepingDocDebt: 'ai-sweeping-doc-debt',
  AiTrimmingRules: 'ai-trimming-rules',
  AskMe: 'ask-me',
  BacklogWorking: 'backlog-working',
  CheckoutInMain: 'checkout-in-main',
  CodebaseDesign: 'codebase-design',
  CodePruningOrphans: 'code-pruning-orphans',
  CommittingWithCommitlint: 'committing-with-commitlint',
  CopyHandoff: 'copy-handoff',
  DocsDrawingDiagrams: 'docs-drawing-diagrams',
  DocsPlanStatus: 'docs-plan-status',
  DocsRevisingPlan: 'docs-revising-plan',
  DocsSweepingReferences: 'docs-sweeping-references',
  DocsSyncingPlan: 'docs-syncing-plan',
  DocsWritingAdr: 'docs-writing-adr',
  DocsWritingDesign: 'docs-writing-design',
  DocsWritingPlan: 'docs-writing-plan',
  DocsWritingSpec: 'docs-writing-spec',
  DocsWritingSpike: 'docs-writing-spike',
  Handoff: 'handoff',
  IntegrationBatch: 'integration-batch',
  IntegrationBranch: 'integration-branch',
  IssuesImplementing: 'issues-implementing',
  ListHandoffs: 'list-handoffs',
  LocalEditingFiles: 'local-editing-files',
  LocalVerifying: 'local-verifying',
  NormalizingComments: 'normalizing-comments',
  PackageVetting: 'package-vetting',
  PickupHandoff: 'pickup-handoff',
  PrAddressing: 'pr-addressing',
  PrFeedback: 'pr-feedback',
  PrFixingCi: 'pr-fixing-ci',
  PrLanding: 'pr-landing',
  PrManaging: 'pr-managing',
  PrMerging: 'pr-merging',
  PrPeerReviewing: 'pr-peer-reviewing',
  PrRebasing: 'pr-rebasing',
  PrReconcilingReviews: 'pr-reconciling-reviews',
  PrReviewing: 'pr-reviewing',
  PrSelfReviewing: 'pr-self-reviewing',
  PrSplittingBranches: 'pr-splitting-branches',
  PrSubmittingReview: 'pr-submitting-review',
  PrSurveying: 'pr-surveying',
  PrWatchingCi: 'pr-watching-ci',
  RefactoringAtScale: 'refactoring-at-scale',
  RefiningDocumentation: 'refining-documentation',
  ReviewPr: 'review-pr',
  RewritingJsdoc: 'rewriting-jsdoc',
  RewritingProse: 'rewriting-prose',
  SessionsStartingBackground: 'sessions-starting-background',
  WorktreesPruning: 'worktrees-pruning',
  WrappingStrings: 'wrapping-strings',
} as const);

/**
 * Defines one committed skill on disk.
 */
export type SkillId = (typeof SkillId)[keyof typeof SkillId];
