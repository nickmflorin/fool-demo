/**
 * Defines the identifier of every committed agent definition on disk, each the name of its file
 * without the extension.
 *
 * The module is generated from the agent definitions on disk by the monorepo workspace and held to
 * them by `yarn workspaces:check`, so an agent added or renamed there is a compile error at every
 * identifier written by hand until it is regenerated.
 */
export const AgentId = Object.freeze({
  BranchSplitPlanner: 'branch-split-planner',
  ClaudeCodeGuide: 'claude-code-guide',
  CodeFixer: 'code-fixer',
  CodeMover: 'code-mover',
  CommentJudge: 'comment-judge',
  ConflictResolver: 'conflict-resolver',
  DesignWriter: 'design-writer',
  FeedbackTriager: 'feedback-triager',
  IssueImplementer: 'issue-implementer',
  JsdocRewriter: 'jsdoc-rewriter',
  LocalVerifier: 'local-verifier',
  PlanAnalyst: 'plan-analyst',
  PlanItemJudge: 'plan-item-judge',
  PlannedCodeWriter: 'planned-code-writer',
  PrFindingRefuter: 'pr-finding-refuter',
  PrLensReviewer: 'pr-lens-reviewer',
  ProseRewriter: 'prose-rewriter',
  ProseWriter: 'prose-writer',
  PrReviewer: 'pr-reviewer',
  PrRuleReviewer: 'pr-rule-reviewer',
  PrWriter: 'pr-writer',
  ReferencesSweeper: 'references-sweeper',
  RulesAuditor: 'rules-auditor',
  RulesCondenser: 'rules-condenser',
  RulesRequirementVerifier: 'rules-requirement-verifier',
  TestFailureTriage: 'test-failure-triage',
  TestWriter: 'test-writer',
  Worker: 'worker',
} as const);

/**
 * Defines one committed agent definition on disk.
 */
export type AgentId = (typeof AgentId)[keyof typeof AgentId];
