import { AttentionCause } from '@tooling/monorepo/model/pr-workflow';

/**
 * Defines how the hook acts on an open obligation or an owed rebase: it holds the turn or denies
 * the call, only warns of it, or stays off.
 */
export const PrAttentionMode = Object.freeze({
  Hold: 'hold',
  Off: 'off',
  Warn: 'warn',
} as const);

export type PrAttentionMode = (typeof PrAttentionMode)[keyof typeof PrAttentionMode];

/**
 * Defines the moments of a session the hook tells apart: a tool call before or after it runs, a
 * prompt, a session start, a stop and the return of a subagent.
 */
export const PrAttentionEventKind = Object.freeze({
  AgentToolReturned: 'agent-tool-returned',
  BeforeCommit: 'before-commit',
  BeforePush: 'before-push',
  Commit: 'commit',
  Post: 'post',
  Prompt: 'prompt',
  SessionStart: 'session-start',
  Stop: 'stop',
  Write: 'write',
} as const);

export type PrAttentionEventKind = (typeof PrAttentionEventKind)[keyof typeof PrAttentionEventKind];

/**
 * Defines the hook event name each event that injects context reports, since Claude Code accepts
 * only these names for injected context.
 */
export const PrAttentionContextEventNames = {
  [PrAttentionEventKind.AgentToolReturned]: 'PostToolUse',
  [PrAttentionEventKind.Commit]: 'PostToolUse',
  [PrAttentionEventKind.Post]: 'PostToolUse',
  [PrAttentionEventKind.Prompt]: 'UserPromptSubmit',
  [PrAttentionEventKind.SessionStart]: 'SessionStart',
} as const;

/**
 * Defines, for each event that checks the pull request, the cause the check reports, whether it is
 * throttled to one check per recheck window, and whether the owner also receives the ledger.
 *
 * The return of a subagent is the {@link PrAttentionEventKind.AgentToolReturned} event, raised by
 * the `PostToolUse` call of the tool that launched the subagent.
 */
export const PrAttentionCheckedEvents = {
  [PrAttentionEventKind.AgentToolReturned]: {
    cause: AttentionCause.AgentReturn,
    isThrottled: false,
    ownerReadsLedger: true,
  },
  [PrAttentionEventKind.Commit]: {
    cause: AttentionCause.Commit,
    isThrottled: true,
    ownerReadsLedger: false,
  },
  [PrAttentionEventKind.Post]: {
    cause: AttentionCause.Post,
    isThrottled: false,
    ownerReadsLedger: false,
  },
  [PrAttentionEventKind.SessionStart]: {
    cause: AttentionCause.SessionStart,
    isThrottled: false,
    ownerReadsLedger: true,
  },
} as const satisfies Partial<
  Record<
    keyof typeof PrAttentionContextEventNames,
    { cause: AttentionCause; isThrottled: boolean; ownerReadsLedger: boolean }
  >
>;

/**
 * Defines the name of the state directory that keeps the hook's claim keys.
 */
export const PrAttentionStateDirectoryName = 'claude-pr-attention';

/**
 * Defines the environment variable that overrides the directory that keeps the hook's claim keys.
 */
export const PrAttentionStateDirectoryVariable = 'PR_ATTENTION_STATE_DIR';

/**
 * Defines the name of the state directory that keeps the ids of the feedback already told.
 */
export const FeedbackStateDirectoryName = 'claude-after-push';

/**
 * Defines the environment variable that overrides the directory that keeps the told feedback ids.
 */
export const FeedbackStateDirectoryVariable = 'AFTER_PUSH_STATE_DIR';

/**
 * Defines the names of the tools that launch a subagent.
 */
export const AgentToolNames: ReadonlySet<string> = new Set(['Agent', 'Task']);

/**
 * Defines the names of the tools that write a file.
 */
export const WriteToolNames: ReadonlySet<string> = new Set([
  'Edit',
  'MultiEdit',
  'NotebookEdit',
  'Write',
]);

export const BashToolName = 'Bash';

export const GitCommitSubcommand = 'commit';

export const GitPushSubcommand = 'push';

/**
 * Defines a command line that runs one of the `pr-feedback`, `repair-duplicates` and
 * `submit-review` scripts through yarn.
 */
export const PostCommandPattern = /\byarn\b.*\b(?:pr-feedback|repair-duplicates|submit-review)\b/;

export const MillisecondsPerMinute = 60_000;

/**
 * Defines the opening of the reason that holds a stop while the session owes open work.
 */
export const ObligationHoldLead =
  'This session owes the pull request work that is still open, under ' +
  '`.rule-library/workflow/after-push.md`: ';

/**
 * Defines the closing phrase of the reason that holds a stop, which names the two ways out and is
 * completed with one runnable defer command for each open obligation.
 */
export const ObligationHoldClosing = 'Do it, or close it with a reason by running';

/**
 * Defines the opening of the reason that denies a commit or a write while a rebase is owed.
 */
export const RebaseDenialLead =
  'This session owes the pull request a rebase before the branch changes: ';

/**
 * Defines the closing phrase of the reason that denies a call while a rebase is owed, which names
 * the two ways out and is completed with one runnable defer command for each owed rebase.
 */
export const RebaseDenialClosing = 'Rebase first, or close it with a reason by running';

/**
 * Defines the sentence that ends the reason that denies a call while a rebase is owed, which says
 * the denial is held once.
 */
export const RebaseDenialRepeat = 'This call is held once, and repeating it goes ahead.';

/**
 * Defines the command that closes an obligation with a reason, to which the pull request number and
 * the obligation id follow as positional arguments and `--reason` is required.
 */
export const DeferCommand = 'yarn workspace @tooling/agents pr-attention defer';
