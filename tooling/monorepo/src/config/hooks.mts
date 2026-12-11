/**
 * Declares every Claude Code hook the repository registers, with the events it runs at and the
 * variable that sets its mode.
 *
 * The file imports only by relative paths, the registry factory and a module of its own package,
 * so it loads in a checkout that has no `node_modules`, where no package resolves by its name.
 */
import { defineRegistry } from '../../../../packages/node-library/src/registry.mts';

import { DeletedLineThreshold } from './change-scope.mts';

/**
 * Defines the harness events a hook can be registered at.
 */
export const ClaudeHookEvent = Object.freeze({
  PostToolUse: 'PostToolUse',
  PostToolUseFailure: 'PostToolUseFailure',
  PreToolUse: 'PreToolUse',
  SessionEnd: 'SessionEnd',
  SessionStart: 'SessionStart',
  Stop: 'Stop',
  SubagentStart: 'SubagentStart',
  SubagentStop: 'SubagentStop',
  UserPromptExpansion: 'UserPromptExpansion',
  UserPromptSubmit: 'UserPromptSubmit',
} as const);

/**
 * Defines one harness event a hook can be registered at.
 */
export type ClaudeHookEvent = (typeof ClaudeHookEvent)[keyof typeof ClaudeHookEvent];

/**
 * Defines what the change-scope gate does when an edit crosses a row, set by `CHANGE_SCOPE_MODE`:
 *
 * 1. **`warn`**: the default. The fact is injected as `additionalContext`, which the harness
 *    delivers beside the edit's tool result. The agent decides for itself, because a hook cannot
 *    tell whether the developer already approved the scope.
 * 2. **`deny`**: a machine's own choice to be held to the rows. The tool call is denied with the
 *    same text as the reason, so the agent has to raise the scope before it can make the edit.
 * 3. **`off`**: the gate does not run, and the agent hears nothing from it.
 */
export const ChangeScopeMode = Object.freeze({ Deny: 'deny', Off: 'off', Warn: 'warn' } as const);

export type ChangeScopeMode = (typeof ChangeScopeMode)[keyof typeof ChangeScopeMode];

export const ChangeScopeModes = Object.values(ChangeScopeMode);

/**
 * Defines the values `DESIGN_DOCUMENT_RULES_MODE` takes.
 */
export const DesignDocumentMode = Object.freeze({
  Hold: 'hold',
  Off: 'off',
  Warn: 'warn',
} as const);

export type DesignDocumentMode = (typeof DesignDocumentMode)[keyof typeof DesignDocumentMode];

export const DesignDocumentModes = Object.values(DesignDocumentMode);

/**
 * Defines the two postures under which the local-verifying gate speaks, which decide what its
 * finding asks for.
 */
export const LocalVerifyingGatePosture = Object.freeze({ Deny: 'deny', Warn: 'warn' } as const);

export type LocalVerifyingGatePosture =
  (typeof LocalVerifyingGatePosture)[keyof typeof LocalVerifyingGatePosture];

/**
 * Defines the identifier of every hook, each the name its registration and its logic go by.
 */
export const ClaudeHookId = Object.freeze({
  // <--- DEMO ONLY ---> run recorder: the demo's activity-log hook, which runs by its own path
  ActivityLog: 'activity-log',
  AfterPush: 'after-push',
  AgentTier: 'agent-tier',
  // <--- DEMO ONLY ---> autopilot: answers AskUserQuestion during an unattended run
  AutopilotAnswers: 'autopilot-answers',
  BulkEditArming: 'bulk-edit-arming',
  ChangeScope: 'change-scope',
  CheckoutHealth: 'checkout-health',
  CheckoutSelection: 'checkout-selection',
  CheckRunner: 'check-runner',
  CommitAttribution: 'commit-attribution',
  ConflictPaths: 'conflict-paths',
  DeprecatedLocalConfig: 'deprecated-local-config',
  DesignDocumentRules: 'design-document-rules',
  DispatchLimit: 'dispatch-limit',
  DocDebtCommitGate: 'doc-debt-commit-gate',
  DocDebtNotice: 'doc-debt-notice',
  DocDebtReport: 'doc-debt-report',
  DocsAdditions: 'docs-additions',
  DraftReadyGate: 'draft-ready-gate',
  GhApiReadOnly: 'gh-api-read-only',
  HindsightProposal: 'hindsight-proposal',
  LocalCorpusWrites: 'local-corpus-writes',
  LocalVerifyingGate: 'local-verifying-gate',
  MergeFeedbackGate: 'merge-feedback-gate',
  MissingInstall: 'missing-install',
  NoVerifyGuard: 'no-verify-guard',
  ParitySyncReminder: 'parity-sync-reminder',
  PrAttention: 'pr-attention',
  PrClaimGate: 'pr-claim-gate',
  PreferClaudeDocsMcp: 'prefer-claude-docs-mcp',
  PreferHaikuExplore: 'prefer-haiku-explore',
  PreferNarrowLint: 'prefer-narrow-lint',
  PreferNativeTools: 'prefer-native-tools',
  PrFeedbackReminder: 'pr-feedback-reminder',
  ProtectGeneratedTrees: 'protect-generated-trees',
  ReconcileReviewLedgers: 'reconcile-review-ledgers',
  RecordSession: 'record-session',
  RecordTouchedCheckout: 'record-touched-checkout',
  RepeatedEditNudge: 'repeated-edit-nudge',
  ResumeCeiling: 'resume-ceiling',
  ReviewAgentReadOnly: 'review-agent-read-only',
  ReviewProcedure: 'review-procedure',
  ReviewRouting: 'review-routing',
  ReviewScope: 'review-scope',
  ReviewWriteGate: 'review-write-gate',
  RuleReminder: 'rule-reminder',
  SessionSentinels: 'session-sentinels',
  SetupWorktree: 'setup-worktree',
  SpendBudgetNotice: 'spend-budget-notice',
  SpendBudgetRecord: 'spend-budget-record',
  SpendBudgetStop: 'spend-budget-stop',
  StopReport: 'stop-report',
  TestTriageCommands: 'test-triage-commands',
  TestWriterScope: 'test-writer-scope',
  ValidateSettings: 'validate-settings',
  WorktreeIsolation: 'worktree-isolation',
  WriteScopeReminder: 'write-scope-reminder',
} as const);

/**
 * Defines the modes a hook can fall back to when its variable is unset, or take from it.
 */
export const HookMode = Object.freeze({
  Ask: 'ask',
  Code: 'code',
  Deny: 'deny',
  Hold: 'hold',
  Keep: 'keep',
  Off: 'off',
  Prose: 'prose',
  Reset: 'reset',
  Warn: 'warn',
} as const);

export type HookMode = (typeof HookMode)[keyof typeof HookMode];

/**
 * Defines where a hook is registered: in `.claude/settings.json` or in a subagent's frontmatter.
 */
export const HookRegistration = Object.freeze({
  Agents: 'agents',
  Settings: 'settings',
} as const);

export type HookRegistration = (typeof HookRegistration)[keyof typeof HookRegistration];

/**
 * Defines the environment variable that sets a hook's mode, and the mode it runs in where the
 * variable is unset.
 */
export interface ClaudeHookMode {
  readonly fallback: HookMode;
  readonly variable: `${Uppercase<string>}_MODE`;
}

/**
 * Defines a hook `.claude/settings.json` registers.
 */
interface SettingsHook {
  /**
   * The words after the hook's identifier in its registration at each event, which pick the mode
   * the hook runs in there. An event absent from the record registers the hook with none.
   */
  readonly arguments?: Readonly<Partial<Record<ClaudeHookEvent, readonly string[]>>>;
  /**
   * The description of what the hook checks at each event it is registered at, which the reference
   * page tabulates beside the registration.
   */
  readonly descriptions: Readonly<Partial<Record<ClaudeHookEvent, string>>>;
  readonly events?: never;
  /**
   * Whether the runner holds the hook closed in a worktree that is unseeded or whose install
   * reaches the fence.
   */
  readonly guarded: boolean;
  readonly id: string;
  readonly mode?: ClaudeHookMode;
  readonly registeredIn: typeof HookRegistration.Settings;
}

/**
 * Defines a hook only a subagent's frontmatter registers, which the reference page lists without a
 * description.
 */
interface AgentHook {
  readonly descriptions?: never;
  readonly events: readonly ClaudeHookEvent[];
  readonly guarded: boolean;
  readonly id: string;
  readonly mode?: ClaudeHookMode;
  readonly registeredIn: typeof HookRegistration.Agents;
}

/**
 * Defines one hook the registry holds.
 */
export type ClaudeHookEntry = AgentHook | SettingsHook;

/**
 * Defines every hook, its events and descriptions, whether the runner guards it, and the variable
 * that sets its mode.
 */
export const ClaudeHooks = defineRegistry(ClaudeHookId, [
  // <--- DEMO ONLY ---> run recorder: described here, run by demo/hooks/activity-log/exec.mts
  {
    descriptions: {
      PostToolUse:
        'A finished tool call, appended to the activity log of the demo run being recorded; it ' +
        'runs asynchronously, answers nothing and writes nothing while no run is recorded',
      PostToolUseFailure:
        'A failed tool call, appended to the activity log of the demo run being recorded',
      PreToolUse:
        'A tool call about to run, appended to the activity log of the demo run being recorded ' +
        'with the brief of an agent it launches',
      SessionEnd: 'An ending session, appended to the activity log of the demo run being recorded',
      SessionStart:
        'A starting session, appended to the activity log of the demo run being recorded with ' +
        'its model and its transcript',
      SubagentStart:
        'A starting subagent, appended to the activity log of the demo run being recorded with ' +
        'its transcript',
      SubagentStop:
        'A finished subagent, appended to the activity log of the demo run being recorded',
    },
    guarded: false,
    id: ClaudeHookId.ActivityLog,
    registeredIn: HookRegistration.Settings,
  },
  // <--- DEMO ONLY ---> autopilot: answers AskUserQuestion during an unattended run
  {
    descriptions: {
      PostToolUse:
        'An `AskUserQuestion` call that returned with the answers autopilot gave it, each ' +
        "recorded in the session's autopilot state as a decision chosen by autopilot",
      PreToolUse:
        'An `AskUserQuestion` call of a session running under autopilot, answered with the ' +
        'option each question marks `(Recommended)`; denied whole, and logged as parked, where ' +
        'a question marks none or its recommended answer deletes data, merges a pull request or ' +
        'writes to a branch of another author no takeover names; it does nothing for a session ' +
        'with no autopilot state',
    },
    guarded: true,
    id: ClaudeHookId.AutopilotAnswers,
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A subagent typed general-purpose, claude or nothing, denied with worker to reissue as; ' +
        'one spawned on a model and effort outside the tiers its agent definition declares in ' +
        "`models`, denied naming the definition's pin; every call to a type whose " +
        'definition is invalid, denied naming its problems; a call to a type with no definition ' +
        'that leaves out a model or an effort, or names a pair outside the default tiers, denied ' +
        'naming the default pair; and a worker call above its tier whose prompt ends in ' +
        "# tier-raise-ok, put to the developer to approve unless the developer's latest " +
        'message named the tier',
    },
    guarded: true,
    id: ClaudeHookId.AgentTier,
    mode: { fallback: HookMode.Deny, variable: 'AGENT_TIER_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A command that runs the `bulk-edit` script with `prose` or `code`, which arms a bulk ' +
        'edit mode that skips the check runner and the write-scope reminder (`code` keeps its ' +
        'prose refusal), put to the ' +
        'developer to approve; `off`, `reset` and `status` pass',
    },
    guarded: true,
    id: ClaudeHookId.BulkEditArming,
    mode: { fallback: HookMode.Ask, variable: 'BULK_EDIT_ARMING_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    arguments: { PreToolUse: ['pre-edit'] },
    descriptions: {
      PreToolUse:
        "An edit crossing one of change-scope.md's path rows (a shared library's surface, the " +
        'migration ledger, the auth theme, the API contract), reported once per row per session, ' +
        `or removing more than ${DeletedLineThreshold} lines beyond those it adds, reported once ` +
        'per file per session; either notice arrives beside the result of the edit that crossed it',
    },
    guarded: true,
    id: ClaudeHookId.ChangeScope,
    mode: { fallback: HookMode.Warn, variable: 'CHANGE_SCOPE_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    arguments: {
      PostToolUse: ['after-edit'],
      Stop: ['at-stop'],
      SubagentStop: ['at-subagent-stop'],
    },
    descriptions: {
      PostToolUse:
        'The one file the tool produced, through every checker the schedule turns on after an edit',
      Stop:
        'The files the session wrote that still differ from `HEAD`, in every checkout it ' +
        'touched, through every checker the schedule turns on at `Stop`; then the local files it ' +
        'wrote, at those cells with every check but Prettier lowered to `warn`, reported apart ' +
        'and never held; what held nothing is left for `stop-report.mts` to hand the agent with ' +
        'the next prompt; a checker lists its first five findings, and a hold identical to the ' +
        "session's last is answered in one line",
      SubagentStop:
        'The files the stopping subagent wrote that still differ from `HEAD`, through the ' +
        'rule-diff check alone, which starts background workers for the files with no verdict ' +
        'and no running judgment, collects the verdicts the workers stored and blocks the ' +
        'subagent with each finding so the agent that wrote a breach fixes it; a file another ' +
        'agent also wrote is reported and never held, and nothing is written to the main ' +
        "session's Stop report",
    },
    guarded: true,
    id: ClaudeHookId.CheckRunner,
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PostToolUse:
        'A successful `git push` from the main session that updates a branch with an open pull ' +
        'request, answered with one notice per pull request naming the reactions the ' +
        '`after-push` rule calls for: a CI watch where the pull request is not a draft and `ci` ' +
        'is `auto` or `ask`, named after each push; a rebase where GitHub reports the pull ' +
        'request conflicting with its base and `conflicts` is `auto` or `ask`, named each push ' +
        "it is seen; and, on the developer's own pull request, a draft included, each group of " +
        "unanswered review feedback whose origin's `feedback` policy is `auto` or `ask`, each " +
        'item named once per session; a push with `--dry-run` or `--delete`, a push by a ' +
        'subagent, every policy `never` (which reads nothing from GitHub), a branch with no open ' +
        'pull request, a mergeability GitHub has not yet computed and a failed read pass without ' +
        'a word',
    },
    guarded: true,
    id: ClaudeHookId.AfterPush,
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      SessionStart:
        "Whether the running Node major matches the `.nvmrc` pin and clears the root manifest's " +
        '`engines.node` floor, and whether every workspace the root manifest declares is present ' +
        'on disk, in every checkout, whether the worktree the session opened in needs seeding or ' +
        '`yarn install`: no `node_modules`, a symlinked one, or a `yarn.lock` that differs from ' +
        'the ' +
        "primary's, whether the clone holds enough merged worktrees to name `yarn " +
        'worktrees:prune`, ' +
        'whether the main checkout, whose skills a session launched in it loads and can keep ' +
        'after moving into a worktree, is behind `origin/main` with skill changes among the ' +
        'commits it is missing, ' +
        'whether `typescript-language-server` is on the `PATH` the `LSP` tool spawns it from, ' +
        'and whether a live `code` or `prose` bulk edit marker holds for the checkout, with its ' +
        'age and the hours it has left',
    },
    guarded: true,
    id: ClaudeHookId.CheckoutHealth,
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A `git commit`, `merge`, `cherry-pick`, `revert` or `am`, a local ref move of main ' +
        '(`update-ref`, `branch -f`, `-m`, `-c` or `-d`), a `push` that would put work on main, ' +
        'and a GitHub API call or MCP file tool (`push_files`, `create_or_update_file`, ' +
        '`delete_file`) writing to main, seen through wrappers (`env`, `sudo`, `xargs`), ' +
        '`sh -c`, `eval` and command substitutions, denied in every mode but `off` with the ' +
        'worktree route named; a branch switch in a ' +
        'primary checkout, denied with the two sanctioned routes named; and a commit, merge, ' +
        'cherry-pick, revert, `am` or push made after the checkout moved off the branch the ' +
        'session first saw it on, denied once per checkout and session with both branches ' +
        'named, after which the moved branch is the baseline and the repeated call passes',
    },
    guarded: true,
    id: ClaudeHookId.CheckoutSelection,
    mode: { fallback: HookMode.Deny, variable: 'CHECKOUT_SELECTION_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A `git commit` whose command carries a co-author trailer naming an AI coding tool, ' +
        'matched by the address the tool writes, denied with the trailer named; it reads only ' +
        'the message the command carries, and it holds under `--no-verify`, which skips the ' +
        'commit-msg hook',
    },
    guarded: true,
    id: ClaudeHookId.CommitAttribution,
    mode: { fallback: HookMode.Deny, variable: 'COMMIT_ATTRIBUTION_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    events: [ClaudeHookEvent.PreToolUse],
    guarded: true,
    id: ClaudeHookId.ConflictPaths,
    registeredIn: HookRegistration.Agents,
  },
  {
    descriptions: {
      SessionStart:
        'Whether the main checkout holds local settings in a deprecated form (a ' +
        '`review.config.local.mts`, or a `workflows` key in `checks.config.local.mts`), ' +
        'answered with context naming each file, where its settings belong now, and the ' +
        '`deprecated-local-config:convert` command the session asks the developer to run; ' +
        'a main checkout with neither hears nothing',
    },
    guarded: true,
    id: ClaudeHookId.DeprecatedLocalConfig,
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PostToolUse:
        'An `EnterPlanMode` call, which hands the session the rules naming `plan` that it has ' +
        'neither read nor been named this session, as context, so they arrive before the plan is ' +
        'drafted',
      PreToolUse:
        'A write to a design document (a file under `docs/engineering-journal/plans/`, `specs/` ' +
        'or `adr/` other than a record, an audit, a finding, a decision log or a question list, ' +
        'under ' +
        "a directory the main checkout's `design-documents.local.json` names, or the plan file " +
        'written in plan mode) and an `ExitPlanMode` call, which carries the plan. A write ' +
        'whose added text names no path, no workspace and no code block is judged on the plan ' +
        'tier alone, and every other write on the signals its added text carries, which for a ' +
        '`Write` and an `ExitPlanMode` call is the whole document: the rules naming `plan` (the ' +
        'core ' +
        'group, and each surface group the document reaches), then the write-gate selection for ' +
        'each repository file it names and for the representative paths of each workspace it ' +
        'names, then the rules naming `fence` its code blocks select, less the rules every turn ' +
        'already holds. Under `hold` the call is denied until each selected rule has been read ' +
        'this ' +
        "session, sharing the write gate's sentinels and its two preconditions; a document " +
        'carrying code and naming no workspace or path is told so, and a call that creates a ' +
        'plan, a spec or a decision record is told where the templates sit. A rule about one ' +
        'programming language is not held through a code block where no block of the document is ' +
        'in that language. A `PreToolUse` notice that ' +
        'holds nothing and the plan-mode context are each composed to fit ' +
        '`AdditionalContextLimit` in `tooling/lib/src/claude-hooks.mts`, the most characters of ' +
        "added context the harness delivers whole: past it, such a notice prints each rule's " +
        'path alone in its two `WRITE SCOPE` lists and then, where that is not enough, in its ' +
        'list of binding rules, and the plan-mode context prints its one list the same way. ' +
        'Where paths alone still do not fit, either one leaves rules out from the end, counts ' +
        'them and records none of them as named. Only the denial that holds a call keeps its ' +
        'full lists. An `Edit` or `MultiEdit` that ' +
        'changes checkbox markers and nothing else, or whitespace, line wrapping, trailing ' +
        'commas, the quote style of string literals and where a string literal is split into ' +
        'pieces joined by `+` in a script language or JSON, or the ' +
        'wrapping of prose within one paragraph outside a fenced block, and nothing else, is ' +
        'never held, and neither is one whose every edit stays inside one checklist item, ticked ' +
        'or reworded, adding no further list item, heading, code fence or file tree, and ' +
        'neither is an `Edit` or `MultiEdit` that changes prose alone, whose original and ' +
        'replacement sit outside every fenced block, file tree and table and carry none, which ' +
        'the hook passes without naming a rule. A ' +
        'document outside every ' +
        'checkout runs the plan tier and the language signal alone, except the plan file',
      UserPromptSubmit:
        'A prompt sent in plan mode, which hands the session, as context, the rules its plan ' +
        'will be held on at `ExitPlanMode` that it has neither read nor been named: the rules ' +
        'naming `plan`, and those the paths and workspaces the prompt names select',
    },
    guarded: true,
    id: ClaudeHookId.DesignDocumentRules,
    mode: { fallback: HookMode.Hold, variable: 'DESIGN_DOCUMENT_RULES_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'An `Agent` or `Task` launch from the main session, recorded as a launch line in the ' +
        "session spend ledger under the call's tool use id, then placed among the launches the " +
        'ledger holds since the author date of the `HEAD` commit: the launch that reaches ' +
        '`DispatchesSinceCommitLimit` is let through with a notice that it is the last, and a ' +
        'launch past the limit is denied under `deny`, the default, and let through with the ' +
        'same text under `warn`; a launch another hook refuses stays counted, and a launch by a ' +
        'subagent, one of an agent type in `DispatchLimitExemptAgentTypes` and a call with no ' +
        'tool use id are passed over',
    },
    guarded: true,
    id: ClaudeHookId.DispatchLimit,
    mode: { fallback: HookMode.Deny, variable: 'DISPATCH_LIMIT_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A `git commit` from the main thread or a subagent (an alias that expands to one ' +
        'included), with `git` matched by basename at command position (the first word, or the ' +
        'first after a separator or a reserved word, past `NAME=value` assignments and seen ' +
        'through wrappers such as `env`, `command`, `sudo` and `xargs`, `sh -c`, `eval` and ' +
        'command substitutions), carrying a file the session doc-debt ledger still holds lines ' +
        'for from this ' +
        'checkout or with no checkout recorded: the files its pathspecs match (every non-option ' +
        'argument, before or after `--`), or the index where none match or `-i` is passed, and ' +
        'with `-a` or `--pathspec-from-file` the tracked modified files too, read in the ' +
        "checkout `git -C` names; under `deny`, the default, the main thread's commit is " +
        'refused with the files, the command that reads the ledger and the sweep skill named, ' +
        "and a subagent's with the files and an instruction to leave the commit to the session " +
        'that dispatched it, which sweeps first; under `warn` it goes through with the same ' +
        'text; debt on files the commit does not carry, a commit preceded by `cd` in the same ' +
        'call or whose `git` carries `--git-dir` or `--work-tree` or follows a `GIT_DIR=` or ' +
        '`GIT_WORK_TREE=` assignment (each with a note on stderr), a `git` off command position ' +
        '(`echo git commit`), a shell alias and a git failure pass',
    },
    guarded: true,
    id: ClaudeHookId.DocDebtCommitGate,
    mode: { fallback: HookMode.Deny, variable: 'DOC_DEBT_COMMIT_GATE_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PostToolUse:
        'A subagent returning to the dispatching session while the session ledger holds a ' +
        'doc-debt line not yet announced to it, which it answers with context naming the line ' +
        'and file counts and the command that reads the ledger, since the agent copying its own ' +
        'list into its report is the one other channel and nothing makes it; an announced line ' +
        'is not repeated until a compaction, and a subagent call and an empty ledger hear nothing',
    },
    guarded: true,
    id: ClaudeHookId.DocDebtNotice,
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      SubagentStop:
        'The doc-debt ledger lines the finishing subagent writes left owing prose, handed back ' +
        "to the dispatching session through the agent's own final report, since the output of a " +
        '`SubagentStop` hook reaches the subagent and not its dispatcher: the agent is kept ' +
        'running once with the list and asked to copy it under a `Doc debt` heading. The same ' +
        'block names, once per file and rule, each file that changed against `HEAD` while a ' +
        'non-git shell command of the finishing subagent was running and that it did not write ' +
        'through Edit or Write, with the rules a write of that change would have been held on ' +
        'and that it never read or carded. A subagent that owes no ledger line and has no such ' +
        'file to name hears nothing',
    },
    guarded: true,
    id: ClaudeHookId.DocDebtReport,
    mode: { fallback: HookMode.Warn, variable: 'SHELL_WRITE_REPORT_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A write adding net new content (a section, a page) to a document marked closed to ' +
        'additions: the file by a marker before its first heading, every page in a module by the ' +
        'marker in its `index.md`, or one passage between a pair; a correction passes. Put to ' +
        'the developer as an approval prompt by default, because the marker makes an addition ' +
        'the ' +
        "author's call and a hook cannot tell a requested one from one nobody asked for",
    },
    guarded: true,
    id: ClaudeHookId.DocsAdditions,
    mode: { fallback: HookMode.Ask, variable: 'DOCS_ADDITIONS_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A call that marks a pull request ready for review: an `update_pull_request` call ' +
        'setting `draft` to false, `gh pr ready` without `--undo`, or a `gh api graphql` request ' +
        'carrying the `markPullRequestReadyForReview` mutation, seen through wrappers (`env`, ' +
        '`sudo`, `xargs`), `sh -c`, `eval` and command substitutions. The call is put to the ' +
        "developer as an approval prompt unless the developer's latest typed message names " +
        '"ready", and a call from a subagent is always put to them; under `ask`, the default, ' +
        'the call is put to the developer, `deny` refuses it, `warn` lets it through with the ' +
        'reason as context, and `off` passes it',
    },
    guarded: true,
    id: ClaudeHookId.DraftReadyGate,
    mode: { fallback: HookMode.Ask, variable: 'DRAFT_READY_GATE_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A Bash call running `gh api`: a call whose every command is a `gh api` GET with no ' +
        'field or input flag, no environment assignment and no output redirect is allowed with ' +
        'no prompt; a `gh api` call that writes (an explicit `-X`/`--method` other than GET, a ' +
        '`-f`/`-F`/`--field`/`--raw-field`/`--input` flag, or the `graphql` endpoint) is put to ' +
        'the developer naming its method, and so is a command that may call `gh api` but cannot ' +
        'be read; a read chained with any other command is left to the permission rules',
    },
    guarded: true,
    id: ClaudeHookId.GhApiReadOnly,
    mode: { fallback: HookMode.Ask, variable: 'GH_API_READ_ONLY_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      Stop:
        'A turn whose final reply carries hindsight or observed-cost wording outside code ' +
        '(such as "next time", "would have saved", "in hindsight" or "over budget") while no ' +
        '`AskUserQuestion` call and no `improve candidate add` command carrying `--options` ' +
        'succeeded since the latest developer prompt or typed slash command, held with the ' +
        'phrase quoted and the fix proposal the inefficiency ' +
        'remarks rule asks for named; a Stop the harness is already continuing is never held',
    },
    guarded: true,
    id: ClaudeHookId.HindsightProposal,
    mode: { fallback: HookMode.Hold, variable: 'HINDSIGHT_PROPOSAL_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'An `Edit` or a `Write` to a local file inside a managed worktree (a path carrying the ' +
        'local marker that git ignores and does not track there), denied with the primary ' +
        "checkout's path named, since the primary checkout is the one writer of the local " +
        "corpus; the worktree's own `.claude/settings.local.json` passes, and the sync keeps an " +
        "edit to it until 'yarn worktrees:sync --carry' takes it to the primary",
    },
    guarded: true,
    id: ClaudeHookId.LocalCorpusWrites,
    mode: { fallback: HookMode.Deny, variable: 'LOCAL_CORPUS_WRITES_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A `git push` whose content no local-verifying run has recorded: under `deny` it is held ' +
        'with the local-verifying skill named as what clears it, and under `warn` it goes ' +
        'through ' +
        "with a report that asks for no run; the comparison is the last local-verifying run's " +
        'tree against the tree the push would send, so an amend or a rebase changing no file ' +
        'keeps its mark',
    },
    guarded: true,
    id: ClaudeHookId.LocalVerifyingGate,
    mode: { fallback: HookMode.Warn, variable: 'LOCAL_VERIFYING_GATE_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A merge of a pull request, whatever its base (`gh pr merge`, the REST merge endpoint, ' +
        'the GraphQL `mergePullRequest` and `enablePullRequestAutoMerge` mutations and ' +
        '`merge_pull_request`), refused while any feedback on it from anyone still waits on a ' +
        'reply, an own thread is unreplied or a pending comment of yours stands, with the pull ' +
        'request, each ' +
        'hold and the `pr-addressing` or `pr-feedback` route named; a merge whose pull request ' +
        'cannot be named, or whose feedback cannot be read, is refused too, because a merge ' +
        'cannot be undone; `warn` advises instead',
    },
    guarded: true,
    id: ClaudeHookId.MergeFeedbackGate,
    mode: { fallback: HookMode.Deny, variable: 'MERGE_FEEDBACK_GATE_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PostToolUseFailure:
        "A Bash command that failed naming a package it could not resolve (through Node's ESM " +
        "loader or `require`, the compiler's missing module or type library, or Vite's import " +
        "analysis) or whose lookup reached a stand-in of the worktrees' fence; hands the session " +
        'the package, or for a type library both its `@types/` package and the package itself, ' +
        "and says to run `yarn install` at the checkout's root and re-run the command before " +
        'reporting it as failing, since that install also rewrites a fence an earlier version ' +
        'wrote. A relative or absolute path, a `node:` builtin and a `@/`, `~/` or `#` alias ' +
        'name a defect an install cannot repair, and pass',
    },
    guarded: false,
    id: ClaudeHookId.MissingInstall,
    mode: { fallback: HookMode.Warn, variable: 'MISSING_INSTALL_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A `git commit`, `git push` or `git rebase` carrying `--no-verify`, or a commit ' +
        'carrying `-n`, which skips the husky hook and every `checks.config.mts` cell it runs; ' +
        'under `warn`, the default, the call goes through with what it skipped named, and under ' +
        "`deny` it is held with the machine owner's `checks.config.local.mts` cell named as " +
        'what turns a check off instead; a `git commit`, `git push` or `git rebase` run with a ' +
        '`CHECKS=off` assignment is denied in every mode but `off`, unless the command ends ' +
        "with `# checks-off-ok`, the marker a bulk-sweep skill's own commit step, the " +
        "`integration-batch` skill's own commits, pushes and rebases or a developer who asked " +
        'for it by name carries',
    },
    guarded: true,
    id: ClaudeHookId.NoVerifyGuard,
    mode: { fallback: HookMode.Warn, variable: 'NO_VERIFY_GUARD_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PostToolUse:
        "An edit to a mirrored rule page, which injects the sync group's other two members once " +
        'per group per session',
    },
    guarded: true,
    id: ClaudeHookId.ParitySyncReminder,
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A `git push`, a `gh api` or GitHub MCP file-tool (`push_files`, ' +
        '`create_or_update_file`, `delete_file`) branch write, a pull request branch update ' +
        '(`gh pr update-branch` or `update_pull_request_branch`), and a comment, reply, label, ' +
        'draft or merge write that names a pull request (`gh pr comment`, `ready`, `merge` and a ' +
        'label `edit`, the `gh api` REST forms, `yarn workspace @tooling/agents pr-feedback`, ' +
        '`merge_pull_request`, `add_issue_comment`, `add_reply_to_pull_request_comment`, a ' +
        '`draft` `update_pull_request` and a `labels` `issue_write`), but no review post, seen ' +
        'through wrappers (`env`, `sudo`, `xargs`), `sh -c`, `eval` and command substitutions, ' +
        'refused only where it is a force push to a branch other than main that pins no lease, ' +
        'whatever sessions are live; any other write passes, with advice naming the owner and ' +
        'the sessions writing to its branch where another live session writes there; `warn` ' +
        'advises in place of the refusal, and a missing reading of the live sessions lets the ' +
        'call through with advice that it was not checked',
    },
    guarded: true,
    id: ClaudeHookId.PrClaimGate,
    mode: { fallback: HookMode.Deny, variable: 'PR_CLAIM_GATE_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PostToolUse:
        'A `submit-review`, `pr-feedback` or `repair-duplicates` post, a `git commit` (checked ' +
        'at most once per recheck interval) and the return of an agent, which run the pull ' +
        "request's state check in the session that owns the work and deliver ledger notices " +
        'alone in any other',
      PreToolUse:
        'A `git commit` or `git push`, which delivers the notices other sessions left on the ' +
        'branch, and the first write to a branch while a rebase is owed, denied once in the ' +
        'owner',
      SessionStart: "The branch's unread ledger notices, and the owner's state check",
      Stop:
        'A turn ending while an open obligation is not deferred, held at most twice in the owner ' +
        'and never in another session',
      UserPromptSubmit: "The branch's unread ledger notices",
    },
    guarded: true,
    id: ClaudeHookId.PrAttention,
    mode: { fallback: HookMode.Hold, variable: 'PR_ATTENTION_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      UserPromptSubmit:
        'A prompt about review feedback, a review from a named reviewer, or an answering verb ' +
        'near a review, a reviewer, or a review, PR or pull request comment or thread, where the ' +
        'prompt or an earlier one in the session names a pull request, which hands the session a ' +
        'reminder to invoke the `pr-addressing` skill first; a prompt that opens by asking for a ' +
        "review of a pull request is left to `pr-reviewing`, and a background task's " +
        'notification, which arrives as a prompt opening on `<task-notification>` or ' +
        '`<cross-session-message>`, is passed over',
    },
    guarded: true,
    id: ClaudeHookId.PrFeedbackReminder,
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A WebFetch of the Claude Code documentation, denied with the `claude-code-guide` agent ' +
        "and the `claude-code-docs` MCP server's tools named: a WebFetch returns a summary of " +
        'the ' +
        'page where the server returns its text, and the project agent of that name, which ' +
        'replaces the built-in one, answers through the server',
    },
    guarded: true,
    id: ClaudeHookId.PreferClaudeDocsMcp,
    mode: { fallback: HookMode.Deny, variable: 'PREFER_CLAUDE_DOCS_MCP_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'An Explore subagent spawned on a model other than Haiku, denied with the argument to add',
    },
    guarded: true,
    id: ClaudeHookId.PreferHaikuExplore,
    mode: { fallback: HookMode.Deny, variable: 'PREFER_HAIKU_EXPLORE_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A full-scope lint or fix script, denied with the narrow replacement named; ' +
        '`# full-lint-ok` downgrades to a prompt; on a branch that moved a root lint input ' +
        '(`tooling/agents/src/checks/root-scope.mts`), a root-scope lint is steered to ' +
        '`eslint:root:cached`',
    },
    guarded: true,
    id: ClaudeHookId.PreferNarrowLint,
    mode: { fallback: HookMode.Deny, variable: 'PREFER_NARROW_LINT_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A shell read, search or one-liner where a first-class tool exists; the destructive ' +
        'shapes (`sed -i`, the shadowed `yarn prettier`) deny whatever the mode',
    },
    guarded: true,
    id: ClaudeHookId.PreferNativeTools,
    mode: { fallback: HookMode.Warn, variable: 'PREFER_NATIVE_TOOLS_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A mutation inside the migration ledger, denied under `deny`, the default, and answered ' +
        'with advice under any other mode; the spec and barrel carve-outs and a migration not ' +
        'yet on the default branch pass, and so does a generator statement (`yarn typeorm` or ' +
        '`migration:generate`, `migration:run` or `migration:revert`, bare or through `yarn ' +
        'workspace`) which writes the tree; a Bash mutation ending in `# generated-tree-ok` is ' +
        'put to the developer as an approval prompt instead, and an Edit or a Write has no such ' +
        'token',
    },
    guarded: true,
    id: ClaudeHookId.ProtectGeneratedTrees,
    mode: { fallback: HookMode.Deny, variable: 'PROTECT_GENERATED_TREES_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PostToolUse:
        'A `Bash` call that wrote a review, a reply or a comment to a pull request whose review ' +
        'ledger is stored, answered by starting one detached worker that reconciles those ' +
        'ledgers against GitHub; the hook reads nothing from GitHub, blocks nothing and says ' +
        'nothing',
      SessionStart:
        'A stored review ledger of a live pull request not reconciled within a day, answered by ' +
        'starting one detached worker that reconciles the stalest ones; the hook reads only the ' +
        'local ledgers, blocks nothing and says nothing',
    },
    guarded: true,
    id: ClaudeHookId.ReconcileReviewLedgers,
    mode: { fallback: HookMode.Warn, variable: 'REVIEW_LEDGER_RECONCILE_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      SessionEnd:
        "Marks the session's entry ended, whatever the reason; a later `--resume` of the same id " +
        'reopens it',
      SessionStart:
        'Registers this session in the ledger, with the checkout it is in and the branch that ' +
        'checkout is on, and on a `startup` prunes entries untouched for over a week',
      Stop:
        "Re-stamps this session's ledger entry with the checkout and branch it is in now, which " +
        'is ' +
        'the only event that sees a session that entered a worktree or a branch that moved under ' +
        'it after it started',
    },
    guarded: true,
    id: ClaudeHookId.RecordSession,
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PostToolUse:
        'Which checkout the edit landed in and which file, recorded once per checkout and once ' +
        'per file per session, so the `Stop` sweep reads every checkout the session touched and ' +
        'only the files it wrote itself, leaving out what a subagent writes, which may still be ' +
        'in progress',
    },
    guarded: true,
    id: ClaudeHookId.RecordTouchedCheckout,
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PostToolUse:
        'The sixth edit in a session that writes the same replacement text, which hands the ' +
        'session the repoint command, `yarn move:paths`, or one scripted rewrite, in place of an ' +
        'edit per file; it never blocks',
    },
    guarded: true,
    id: ClaudeHookId.RepeatedEditNudge,
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A `SendMessage` from the main session to a subagent whose context is past ' +
        '`ResumeContextCeiling`, denied with the instruction to dispatch a fresh agent instead',
    },
    guarded: true,
    id: ClaudeHookId.ResumeCeiling,
    mode: { fallback: HookMode.Deny, variable: 'RESUME_CEILING_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    events: [ClaudeHookEvent.PreToolUse],
    guarded: true,
    id: ClaudeHookId.ReviewAgentReadOnly,
    registeredIn: HookRegistration.Agents,
  },
  {
    descriptions: {
      PreToolUse:
        "Records the main agent's `pr-reviewing` steps in a per-session ledger: a `pr-reviewing` " +
        '`Skill` call opens a review, a `pr-peer-reviewing` or `pr-self-reviewing` `Skill` call ' +
        'opens one only where no open review has launched a `pr-reviewer` or a ' +
        '`pr-rule-reviewer` or read a diff, and a pull request diff read (a `gh pr diff`, or a ' +
        '`pull_request_read` at `get_diff` or `get_files`), a `code-review` `Skill` call and an ' +
        '`Agent` call launching a `pr-reviewer`, a `pr-rule-reviewer` or a `pr-finding-refuter` ' +
        "are recorded against it; a subagent's calls are passed over but for an `Agent` call " +
        'launching a `pr-finding-refuter`, a launch the ledger records and no `Stop` requires, ' +
        "and a `pr-reviewer` agent's `SubagentHandback` call carrying a non-empty message, " +
        'recorded as that reviewer reporting once per agent; nothing is denied',
      Stop:
        'A turn ending a `pr-reviewing` review that launched a `pr-reviewer` or a ' +
        '`pr-rule-reviewer` or read a pull request diff, held where a step is missing since the ' +
        'review opened: the review claim, for each pull request a reviewer was launched for and ' +
        'at least one where no launch names a pull request (a `/reviewing` comment ' +
        '`pr-feedback` posted, or a skip recorded with ' +
        '`review-claim:skip`), a `pr-reviewer` launch, a passing `yarn rules:coverage` check ' +
        "recorded after every reviewer launch for that launch's pull request (any pull request " +
        'where the launch names none), a composed review, or a settled defects part (a refused ' +
        'step, else the latest composed review settling it, or a `code-review` launch where ' +
        'none is composed). The hold names the missing steps and states the out (the developer ' +
        'stopped the review); a Stop that finds every step, or no step recorded since the last ' +
        'hold, closes the review instead, a Stop the harness is already continuing is never ' +
        'held, and a Stop while a `pr-reviewer` or a `pr-rule-reviewer` runs in the background ' +
        'passes and records nothing',
      SubagentStop:
        'A `pr-reviewer` agent finishing with a non-empty last message while a review is open, ' +
        'recorded as that reviewer reporting, once per agent whatever its handback recorded; an ' +
        'agent that ends with no message records nothing, and the hook hands nothing back',
      UserPromptExpansion:
        'A typed `/pr-reviewing`, which opens a review in the ledger the `PreToolUse` ' +
        'registration records against, and a typed `/pr-peer-reviewing` or `/pr-self-reviewing`, ' +
        'which opens one only where no open review has launched a `pr-reviewer` or a ' +
        '`pr-rule-reviewer` or read a diff',
    },
    guarded: true,
    id: ClaudeHookId.ReviewProcedure,
    mode: { fallback: HookMode.Hold, variable: 'REVIEW_PROCEDURE_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A `Skill` call whose name is plain `review`, or pairs `pr` (or `pull-request`) with ' +
        '`review`, `audit`, `critique` or `inspect` as whole words, and is not `pr-reviewing`, ' +
        '`pr-addressing` or a name in `REVIEW_ROUTING_ALLOW`, a plugin prefix counting as part ' +
        'of the name, or a built-in `code-review` or `security-review` call: the hook opens a ' +
        'capture for the skill in the session review procedure log, so its findings fill the ' +
        'correctness part of one composed review and its posts are held until the developer ' +
        'types a new prompt, and the reason names the `pr-reviewing` command that composes ' +
        'them. Outside a `pr-reviewing` review, either built-in opens a capture only where its ' +
        'arguments name a pull request; inside one, `security-review` opens a capture whatever ' +
        'its arguments, and `code-review` opens none. Where the call names no session to record ' +
        'the capture in, a third-party review skill is refused under `deny`, the default, ' +
        'while `warn` lets it through with a reason naming `pr-reviewing` as context',
      UserPromptExpansion:
        'A typed slash command whose name is a review skill the `PreToolUse` registration ' +
        'captures, registered only for command names containing `review`, `audit`, `critique` ' +
        'or `inspect`: the hook opens a capture for it, as that registration does. Where the ' +
        'command names no session to record the capture in, a third-party review skill is ' +
        'blocked under `deny`, the default, with a reason telling the developer to run ' +
        '`/pr-reviewing` instead, while `warn` lets it through with that reason as context',
    },
    guarded: true,
    id: ClaudeHookId.ReviewRouting,
    mode: { fallback: HookMode.Deny, variable: 'REVIEW_ROUTING_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        "A read of a pull request's diff (a `gh pr diff`, or a `pull_request_read` at `get_diff` " +
        "or `get_files`), whatever skill or request makes it: lists the pull request's changed " +
        'files through `gh`, writes them to a list of its own per pull request, and hands the ' +
        'session the chunk protocol for reading them, then the path of every rule the bundler ' +
        'selects, the write-only ones marked, and every lens, once per pull request per session, ' +
        'so a review a third-party skill runs reads the rules the `pr-reviewing` skill reads. It ' +
        'stays silent in a session with a `pr-reviewing` review open, since that skill decides ' +
        'what loads by the checks the review runs, and for a pull request with an open capture, ' +
        "since a captured review skill's findings fill the correctness part of one composed " +
        "review. The hook acts only on pull requests of the checkout's `origin` repository: a " +
        'diff read that names another repository, through `--repo`, a pull request URL or the ' +
        "`owner` and `repo` arguments, is ignored, because this repository's rules would be " +
        "matched against another project's paths",
    },
    guarded: true,
    id: ClaudeHookId.ReviewScope,
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'Every pull request write through a `gh` call in Bash, classed as a ' +
        'review, a review comment, a reply, a comment, an edit or maintenance; a review or a ' +
        "review comment whose payload the pull request's ledger has not recorded is refused " +
        'only while a capture a review skill opened in the session is holding, which it does ' +
        'until the developer types a new prompt, and covers the pull request (where either names ' +
        'none, it covers it), with a reason naming `pr-reviewing --code-review=captured`, and ' +
        'otherwise passes; a reply, a comment or an edit whose payload the pull ' +
        "request's ledger has not recorded is refused naming the `pr-feedback` subcommand that " +
        'formats it; a reply, a comment or an edit the ledger records as ' +
        'already posted is refused as a second copy, one it records as still posting or with an ' +
        'unknown outcome is refused naming the `pr-feedback` subcommand and its ' +
        '`--confirmed-absent` flag, for use once the pull request shows the earlier post did ' +
        'not land, and one it records as failed passes; under `deny` a ' +
        'refused review or review comment is captured for the session; a command comment such ' +
        'as `/reviewing` and every ' +
        'maintenance call pass; under `deny`, the default, the call is refused, while `warn` ' +
        'lets it through with the reason as context',
    },
    guarded: true,
    id: ClaudeHookId.ReviewWriteGate,
    mode: { fallback: HookMode.Deny, variable: 'REVIEW_WRITE_GATE_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A call touching a subject a rule governs (a spec, an eslint-disable, a PR or issue ' +
        'creation through either `gh` or the MCP server, a manifest edit), which injects the ' +
        "rule's " +
        'path once per subject per session; a pull request create (MCP, `gh`, `hub`, or a REST ' +
        'or GraphQL call), a body edit or an `AskUserQuestion` call is instead held once per ' +
        'session on the rules that govern it (work-attribution and pr-descriptions, ' +
        'integration-branch and trial-merge on a create, and questions-to-the-developer on a ' +
        'question), the create hold naming the integration branches the last fetch listed: ' +
        'under `deny`, the default, ' +
        "the call is refused with each rule's full text, or its requirements card where the rule " +
        'loads when the session starts and the card is complete, and the repeat passes; under ' +
        '`warn` the same text arrives as context; `PR_RULES_MODE` takes `deny` (default), ' +
        '`warn` or `off`, and `off` turns off only that hold, the once-per-subject reminders ' +
        'being advice in every mode',
    },
    guarded: true,
    id: ClaudeHookId.RuleReminder,
    mode: { fallback: HookMode.Deny, variable: 'PR_RULES_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      SessionStart:
        "On a `compact` or `clear` start, clears the session's reminder sentinels so every " +
        'reminder fires again and names the write-only rules handed over before the compaction, ' +
        'clearing the write-scope read sentinels too only where the mode is `reset`; on ' +
        '`startup`, prunes sentinels older than a week',
    },
    guarded: true,
    id: ClaudeHookId.SessionSentinels,
    mode: { fallback: HookMode.Keep, variable: 'WRITE_SCOPE_COMPACTION_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    arguments: { PostToolUse: ['--hook'], SessionStart: ['--hook'], SubagentStart: ['--hook'] },
    descriptions: {
      PostToolUse:
        'The worktree `EnterWorktree` created or entered, seeded as the `SessionStart` row seeds ' +
        'one; the hook runs before the next tool call, so every other hook in the new worktree ' +
        'loads its own `@tooling/agents`',
      SessionStart:
        "A worktree the payload's `cwd` names that has no `node_modules` yet, which it seeds " +
        'from ' +
        'the primary checkout before the session uses it: Claude Code was observed on 2026-10-04 ' +
        'to create a worktree without a checkout, so `post-checkout` never seeds one, and this ' +
        'is how a session started with `claude --worktree` gets its tree. Reports what it seeded ' +
        'and a seed that failed partway, and where it seeded `node_modules`, tells the session ' +
        'to run ' +
        "`yarn install` over it, since the hook's output has to be its JSON alone and its " +
        'timeout ' +
        'would kill an install partway. In a worktree it seeded before, it brings the local ' +
        'corpus ' +
        "level with the primary's instead, and reports only an entry that changed or a refresh " +
        'that failed',
      SubagentStart:
        'The worktree a subagent started with `isolation: worktree` works in, found from the ' +
        "payload's `cwd` or, where that names a checkout needing no seed, from its `agent_id`, " +
        "and seeded as the `SessionStart` row seeds one; a subagent sharing its parent's " +
        'checkout ' +
        'finds `node_modules` there and is left alone',
    },
    guarded: false,
    id: ClaudeHookId.SetupWorktree,
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PostToolUse:
        'A subagent returning to the dispatching session while the spend ledger holds a breach ' +
        'not yet announced to it, answered with context that describes only the latest such ' +
        'breach of each agent and asks the session to name it in one line in its next reply and ' +
        'keep working; a subagent call and an empty ledger hear nothing',
      UserPromptSubmit:
        'The same notice on the next prompt, which reaches a session whose breach came from a ' +
        'background agent finishing between turns, since a `SubagentStop` hook reaches only the ' +
        'subagent that is stopping',
    },
    guarded: true,
    id: ClaudeHookId.SpendBudgetNotice,
    mode: { fallback: HookMode.Warn, variable: 'SPEND_BUDGET_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      SubagentStop:
        'A finished subagent, recorded in the session spend ledger as a breach line when its ' +
        'last dispatch read more tokens or ran longer than its budget, which is its ' +
        "type's, raised on each figure to the orchestrator budget where the dispatch launched " +
        'agents of its own other than ones of a type exempt from the dispatch limit, and its ' +
        'time leaves out what it spent waiting on any agent it launched, in that dispatch or an ' +
        'earlier one; it hands nothing back, since its output reaches the subagent and not its ' +
        'dispatcher',
    },
    guarded: true,
    id: ClaudeHookId.SpendBudgetRecord,
    mode: { fallback: HookMode.Warn, variable: 'SPEND_BUDGET_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'Any tool call of a subagent whose last dispatch has read more tokens than its budget, ' +
        'denied with the instruction to make no further call and end with its report',
    },
    guarded: true,
    id: ClaudeHookId.SpendBudgetStop,
    mode: { fallback: HookMode.Deny, variable: 'SPEND_BUDGET_STOP_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      UserPromptSubmit:
        "What the session's last `Stop` pass reported without holding the turn, handed to the " +
        'agent as context once per distinct report, marked as a report to act on only where the ' +
        "prompt's work reaches the file",
    },
    guarded: true,
    id: ClaudeHookId.StopReport,
    registeredIn: HookRegistration.Settings,
  },
  {
    events: [ClaudeHookEvent.PreToolUse],
    guarded: true,
    id: ClaudeHookId.TestTriageCommands,
    registeredIn: HookRegistration.Agents,
  },
  {
    events: [ClaudeHookEvent.PreToolUse],
    guarded: true,
    id: ClaudeHookId.TestWriterScope,
    registeredIn: HookRegistration.Agents,
  },
  {
    arguments: { SessionStart: ['--session'] },
    descriptions: {
      SessionStart:
        'The merged `env` blocks of both settings files against the override registry; reports ' +
        'an invalid value or an unrecognized name',
    },
    guarded: false,
    id: ClaudeHookId.ValidateSettings,
    registeredIn: HookRegistration.Settings,
  },
  {
    descriptions: {
      PreToolUse:
        'A call resolving into another checkout of this repository, denied with the two ' +
        'sanctioned routes named',
    },
    guarded: true,
    id: ClaudeHookId.WorktreeIsolation,
    mode: { fallback: HookMode.Deny, variable: 'WORKTREE_ISOLATION_MODE' },
    registeredIn: HookRegistration.Settings,
  },
  {
    arguments: { PostToolUse: ['record'], Stop: ['stop'] },
    descriptions: {
      PostToolUse:
        'Which rules the call read (a `Read` of a rule file in any of its trees, or of its card ' +
        'file, with no offset and no limit), recorded for the context that read it, which is ' +
        'what the gate above checks; a windowed read releases nothing. It also logs each other ' +
        'file a subagent reads, and each file an `Edit`, `Write` or `MultiEdit` landed in, as ' +
        '[Path Logs](../../rules/loading-state.md#path-logs) describes. An `Edit`, `Write` or ' +
        '`MultiEdit` of a script by a context outside the prose audience records, unless the ' +
        'write changes comments and JSDoc blocks alone and only mildly, a doc-debt ' +
        'ledger line for each top-level declaration the write touched that carries a JSDoc ' +
        'block or is exported and new, which `rules:doc-debt`, the `doc-debt-report`, ' +
        '`doc-debt-notice` and `doc-debt-commit-gate` hooks and the `ai-sweeping-doc-debt` skill ' +
        'read',
      PreToolUse:
        'A write to a file governed by a rule that attaches on write rather than on read, other ' +
        'than an `Edit` or `MultiEdit` that changes module specifiers and nothing else. A write ' +
        'to a generated file that `tooling/monorepo/src/config/regeneration.mts` declares is ' +
        'refused instead, with the command that regenerates it, and holds on no rule. A rule ' +
        'naming `write` governs every write, and one naming only `create` governs a write that ' +
        'creates the file: one with nothing on disk at the path when the hook runs, so a `Write` ' +
        'over an existing file is not a create. A rule with no gate in ' +
        '`tooling/monorepo/src/model/rules/selection/gates/detectors.mts` holds the write ' +
        'wherever its `paths` match and its `select.exclude` does not, and a rule with a gate ' +
        'holds it where the part of the file the ' +
        "write changes carries the gate's construct (a JSDoc block above a component, a margin " +
        "utility, a spec's table): each top-level statement of a script, with its leading " +
        'comments and JSDoc blocks, and each block of a markdown page the change overlaps, read ' +
        'in the file as the write leaves it, or the whole file where the write creates it or ' +
        'the gate reads a fact of the whole file, as the environment-variables gate does. It ' +
        'holds until the rule is released for the writing context, by a full read or a ' +
        'delivered card among the ways ' +
        '[What Releases a Hold](../../rules/write-gate/loading.md#what-releases-a-hold) ' +
        'sets out, and a retry before then is held again. A design document, a ' +
        'file under `docs/engineering-journal/plans/`, `specs/` or `adr/` other than a record ' +
        '(an audit, a finding, a decision log or a question list), is held on every rule its ' +
        'path selects, gated or not. Any other markdown page outside `.rule-library/`, ' +
        '`.claude/rules/`, `.github/instructions/` and `docs/wiki/practices/` is also held on ' +
        'each rule naming `fence` that a code block the write changes selects: a block whose ' +
        'language ' +
        'tag names ' +
        "a file type the rule's `paths` match through a glob naming no folder (`ts`, " +
        '`typescript` and `TypeScript` all read as `.ts`) and, for a gated rule, whose own text ' +
        "carries the gate's construct; a design document's blocks are left to the " +
        "design-document hook, and a record's blocks select no rule. A gated rule the text " +
        'does not exercise is counted once per session and never holds the write: inside the ' +
        'deny where another rule holds it, and as context beside a write that goes through ' +
        'otherwise. ' +
        'The gate holds only where a read can be recorded: where the state directory cannot be ' +
        'written, or where the settings it reads, which The Shape Every Registration Takes ' +
        'names, do not register the PostToolUse recorder below, it holds nothing, names every ' +
        'governing rule instead, and says which precondition failed. A write whose added text is ' +
        'carried from code the checkout already holds, once import lines, listed names and ' +
        'punctuation are set aside and at most a tenth of the lines of twenty characters or ' +
        'more is absent as a whole line from every other file, is held on no rule about what a ' +
        'file contains, and text of import lines and listed names alone is not carried: an edit ' +
        'to an existing file is not held at all, and a created file is held only on the rules ' +
        'about where it goes. An edit that resolves conflict hunks by keeping exactly one side ' +
        'of every hunk counts as carried too, and ' +
        '[The Test for Carried Text](../../rules/write-gate/index.md#the-test-for-carried-text) ' +
        'says when the gate runs the test. An `Edit` or a `MultiEdit` that changes only the ' +
        'module ' +
        'specifiers of imports and re-exports, each to another path of the same kind (a ' +
        'relative specifier to a relative one, a package specifier to a path in the same ' +
        'package), or only whitespace, line wrapping, trailing commas, the quote style of ' +
        'string literals and where a string literal is split into pieces joined by `+` in a ' +
        'script language or JSON, or only the rewrap of a markdown ' +
        'paragraph outside a fenced block, is not held on any rule; a template literal, JSX ' +
        'text, a line break after `return` or ending a line comment and a file whose ' +
        'whitespace is syntax, a stylesheet included, are never format-only. An `Edit` or a ' +
        '`MultiEdit` of a script file that changes no code construct, read through the ' +
        'TypeScript scanner, is held only on the rules whose `select.text` names a kind of ' +
        'text it ' +
        'changes: `jsdoc` for a JSDoc block, `comment` for another comment, `string` for a ' +
        'string literal, and none for reordered import statements; a change to a directive ' +
        'comment other than a reworded reason, an unterminated token, a template with a ' +
        'substitution and a slash keep every rule, and ' +
        '[A Reworded Directive Reason]' +
        '(../../rules/write-gate/index.md#a-reworded-directive-reason) ' +
        'says what a reworded reason keeps. ' +
        'A mild edit to an existing comment or JSDoc block (a reflow, a renamed token, or a few ' +
        "unjoined changed words, as the write gate's reference page defines it) is not denied " +
        'under `PROSE DEFERRED` and, where it adds no top-level declaration, is not held on the ' +
        'rules whose `select.text` names only `jsdoc` or `comment`. ' +
        'A rule whose gate reads a manifest holds a `package.json` write only where a key the ' +
        'rule governs ' +
        'changes',
      Stop:
        'Raises once, as a block of the turn, every rule with a warn hold that the gate ' +
        'listed against a file where a write by the main context landed since its last raise, ' +
        'and that was never read, so the session reads it and brings the files into line or ' +
        'lists it ' +
        'in one line as not fitting; a turn already answering a stop hold is let end, ' +
        "and a subagent's " +
        "writes are never raised to the context that sent it. The block's reason is one line " +
        'that names the sections present with their counts and the absolute path ' +
        'of a file under `.cache/stop-notices/`, one file per notice, holding the ' +
        'full text, and it tells the session to read that file and act on it; where the file ' +
        'cannot be written, the reason is the full text. The file also names, once ' +
        'per file and rule, each file that changed against `HEAD` while a non-git shell command ' +
        'of the main context was running, with the rules a write of that change would have been ' +
        'held on and that the main context never read or carded; a generated file, a ' +
        'machine-written path and a deletion are left out, and a rename is judged against the ' +
        "old path's text",
    },
    guarded: true,
    id: ClaudeHookId.WriteScopeReminder,
    mode: { fallback: HookMode.Warn, variable: 'SHELL_WRITE_REPORT_MODE' },
    registeredIn: HookRegistration.Settings,
  },
] as const satisfies readonly ClaudeHookEntry[]);

/**
 * Defines the identifier of one hook {@link ClaudeHooks} holds.
 */
export type ClaudeHookId = (typeof ClaudeHookId)[keyof typeof ClaudeHookId];
