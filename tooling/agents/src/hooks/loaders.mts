/**
 * Registers how the runner reaches each hook's function.
 *
 * The runner reads this file before the worktree guard has decided whether the hook may run, so it
 * imports nothing at load but the hook identifiers, by a relative path, and every hook's module is
 * reached through a deferred import.
 */
import type { Hook } from '@tooling/lib/claude-hooks';

import { ClaudeHookId } from '../../../monorepo/src/config/hooks.mts';

/**
 * Defines the deferred import that yields a hook's function, which the runner calls only once the
 * worktree guard has let the hook through.
 */
export type HookLoader = () => Promise<Hook>;

// <--- DEMO ONLY ---> run recorder: activity-log runs by the demo's own path
type ScriptHookId = (typeof ClaudeHookId)['ActivityLog' | 'SetupWorktree' | 'ValidateSettings'];

/**
 * Defines the loader of every hook the runner runs, keyed by the hook's identifier.
 *
 * Each loader is a literal dynamic import because a static one is linked when this file loads,
 * before the guard runs, so a worktree missing a package the hook needs would fail with a
 * `SyntaxError` rather than be held closed.
 *
 * The hook `MissingInstall` is loaded by a relative path, unlike the other `@tooling/github` hooks,
 * because it is the hook that reports a worktree with no install, and a package specifier does not
 * resolve there.
 */
export const HookLoaders = {
  [ClaudeHookId.AfterPush]: () =>
    import('../pr-workflow/hooks/after-push/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.AgentTier]: () =>
    import('../subagents/hooks/agent-tier/hook.mts').then(({ hook }) => hook),
  // <--- DEMO ONLY ---> autopilot: answers AskUserQuestion during an unattended run
  [ClaudeHookId.AutopilotAnswers]: () =>
    import('../guards/hooks/autopilot-answers/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.BulkEditArming]: () =>
    import('../sweeps/hooks/bulk-edit-arming/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.ChangeScope]: () =>
    import('../guards/hooks/change-scope/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.CheckoutHealth]: () =>
    import('@tooling/github/checkouts/hooks/checkout-health/hook').then(({ hook }) => hook),
  [ClaudeHookId.CheckoutSelection]: () =>
    import('@tooling/github/checkouts/hooks/checkout-selection/hook').then(({ hook }) => hook),
  [ClaudeHookId.CheckRunner]: () =>
    import('../checks/hooks/check-runner/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.CommitAttribution]: () =>
    import('@tooling/github/commits/hooks/commit-attribution/hook').then(({ hook }) => hook),
  [ClaudeHookId.ConflictPaths]: () =>
    import('../skills/pr-rebasing/hooks/conflict-paths/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.DeprecatedLocalConfig]: () =>
    import('../deprecated-local-config/hooks/deprecated-local-config/hook.mts').then(
      ({ hook }) => hook,
    ),
  [ClaudeHookId.DesignDocumentRules]: () =>
    import('../rules/design-documents/hooks/design-document-rules/hook.mts').then(
      ({ hook }) => hook,
    ),
  [ClaudeHookId.DispatchLimit]: () =>
    import('../subagents/hooks/dispatch-limit/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.DocDebtCommitGate]: () =>
    import('../doc-debt/hooks/doc-debt-commit-gate/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.DocDebtNotice]: () =>
    import('../doc-debt/hooks/doc-debt-notice/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.DocDebtReport]: () =>
    import('../doc-debt/hooks/doc-debt-report/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.DocsAdditions]: () =>
    import('@tooling/docs/wiki/hooks/docs-additions').then(({ hook }) => hook),
  [ClaudeHookId.DraftReadyGate]: () =>
    import('../guards/hooks/draft-ready-gate/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.GhApiReadOnly]: () =>
    import('../guards/hooks/gh-api-read-only/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.HindsightProposal]: () =>
    import('../sessions/hooks/hindsight-proposal/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.LocalCorpusWrites]: () =>
    import('@tooling/github/worktrees/hooks/local-corpus-writes/hook').then(({ hook }) => hook),
  [ClaudeHookId.LocalVerifyingGate]: () =>
    import('../skills/local-verifying/hooks/local-verifying-gate/hook.mts').then(
      ({ hook }) => hook,
    ),
  [ClaudeHookId.MergeFeedbackGate]: () =>
    import('../skills/pr-merging/hooks/merge-feedback-gate/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.MissingInstall]: () =>
    import('../../../github/src/worktrees/hooks/missing-install/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.NoVerifyGuard]: () =>
    import('../checks/hooks/no-verify-guard/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.ParitySyncReminder]: () =>
    import('../rules/hooks/parity-sync-reminder/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.PrAttention]: () =>
    import('../pr-workflow/hooks/pr-attention/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.PrClaimGate]: () =>
    import('../guards/hooks/pr-claim-gate/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.PreferClaudeDocsMcp]: () =>
    import('../guards/hooks/prefer-claude-docs-mcp/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.PreferHaikuExplore]: () =>
    import('../guards/hooks/prefer-haiku-explore/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.PreferNarrowLint]: () =>
    import('../guards/hooks/prefer-narrow-lint/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.PreferNativeTools]: () =>
    import('../guards/hooks/prefer-native-tools/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.PrFeedbackReminder]: () =>
    import('../skills/pr-addressing/hooks/pr-feedback-reminder/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.ProtectGeneratedTrees]: () =>
    import('../guards/hooks/protect-generated-trees/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.ReconcileReviewLedgers]: () =>
    import('../skills/pr-reconciling-reviews/hooks/reconcile-review-ledgers/hook.mts').then(
      ({ hook }) => hook,
    ),
  [ClaudeHookId.RecordSession]: () =>
    import('../sessions/hooks/record-session/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.RecordTouchedCheckout]: () =>
    import('@tooling/github/checkouts/hooks/record-touched-checkout/hook').then(({ hook }) => hook),
  [ClaudeHookId.RepeatedEditNudge]: () =>
    import('../path-moving/hooks/repeated-edit-nudge/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.ResumeCeiling]: () =>
    import('../subagents/hooks/resume-ceiling/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.ReviewAgentReadOnly]: () =>
    import('../subagents/hooks/review-agent-read-only/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.ReviewProcedure]: () =>
    import('../skills/pr-reviewing/hooks/review-procedure/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.ReviewRouting]: () =>
    import('../skills/pr-reviewing/hooks/review-routing/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.ReviewScope]: () =>
    import('../skills/pr-reviewing/hooks/review-scope/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.ReviewWriteGate]: () =>
    import('../skills/pr-feedback/hooks/review-write-gate/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.RuleReminder]: () =>
    import('../rules/hooks/rule-reminder/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.SessionSentinels]: () =>
    import('../rules/reads/hooks/session-sentinels/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.SpendBudgetNotice]: () =>
    import('../subagents/hooks/spend-budget-notice/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.SpendBudgetRecord]: () =>
    import('../subagents/hooks/spend-budget-record/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.SpendBudgetStop]: () =>
    import('../subagents/hooks/spend-budget-stop/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.StopReport]: () =>
    import('../checks/hooks/stop-report/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.TestTriageCommands]: () =>
    import('../subagents/hooks/test-triage-commands/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.TestWriterScope]: () =>
    import('../subagents/hooks/test-writer-scope/hook.mts').then(({ hook }) => hook),
  [ClaudeHookId.WorktreeIsolation]: () =>
    import('@tooling/github/worktrees/hooks/worktree-isolation/hook').then(({ hook }) => hook),
  [ClaudeHookId.WriteScopeReminder]: () =>
    import('../rules/hooks/write-scope-reminder/hook.mts').then(({ hook }) => hook),
} satisfies Record<Exclude<ClaudeHookId, ScriptHookId>, HookLoader>;
