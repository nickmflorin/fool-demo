import { z } from 'zod';

import { DeletedLineThreshold } from './change-scope.mts';
import { HookMode } from './hooks.mts';

/**
 * Defines the four shapes an override variable takes:
 *
 * 1. **`mode`**: switches a guard between denying, advising and silence
 * 2. **`policy`**: selects between behaviors of a hook that neither decides a call nor runs a
 *    checker
 * 3. **`path`**: relocates a hook's sentinel directory so a test does not share state with a real
 *    session, and is never carried by the committed settings
 * 4. **`list`**: holds a comma-separated list of names a machine supplies, has no fixed set of
 *    values, and is never required in the committed settings
 *
 * The check schedule in `checks.config.mts` decides which checks run when, and no variable here
 * reaches it.
 */
export const OverrideKind = Object.freeze({
  List: 'list',
  Mode: 'mode',
  Path: 'path',
  Policy: 'policy',
} as const);

export type OverrideKind = (typeof OverrideKind)[keyof typeof OverrideKind];

const OverrideSchema = z
  .object({
    default: z.string().min(1),
    hook: z.string().regex(/^[a-z-]+\.(sh|mjs|mts)$/),
    kind: z.nativeEnum(OverrideKind),
    meaning: z.string().min(1),
    name: z.string().regex(/^[A-Z][A-Z0-9_]+$/),
    /**
     * Whether the directory holds once-per-session reminder sentinels, which the session-sentinels
     * hook clears when the context is compacted so every reminder fires again. A directory holding
     * a ledger something reads back, such as the touched checkouts the check runner sweeps at
     * `Stop`, leaves this unset, because clearing it would lose state rather than repeat a
     * reminder.
     */
    resetsOnCompaction: z.boolean().optional(),
    values: z.array(z.string().min(1)).min(1).optional(),
  })
  .refine(
    entry =>
      entry.kind === OverrideKind.Path ||
      entry.kind === OverrideKind.List ||
      entry.values !== undefined,
    {
      message: 'a mode or policy override lists the values it admits',
    },
  )
  .refine(entry => entry.kind !== OverrideKind.List || entry.values === undefined, {
    message: 'a list override admits any list of names, so it declares no values',
  })
  .refine(entry => entry.values === undefined || entry.values.includes(entry.default), {
    message: 'the default is one of the admitted values',
  })
  .refine(entry => entry.kind === OverrideKind.Path || entry.resetsOnCompaction === undefined, {
    message: 'only a path override holds sentinels to reset',
  });

/**
 * Defines the placeholder a path override's default spells the OS temp directory with, since the
 * real directory differs per machine and the reference page prints the default as text.
 */
export const TempDirPlaceholder = '<the OS temp dir>';

/**
 * Defines one environment variable a hook reads to change its behaviour.
 */
export type Override = z.infer<typeof OverrideSchema>;

/**
 * Defines the three values every guard admits, in the order the reference page lists them. A guard
 * decides whether a call may proceed, so each value is a decision on the tool call the agent just
 * made:
 *
 * 1. **`deny`**: the call is refused before it runs, and the refusal's reason names the route that
 *    stays inside the rule, such as the narrow lint script, the first-class tool, `EnterWorktree`
 *    or the `model` argument. The agent reissues the call in that shape.
 * 2. **`warn`**: the call runs, and the same text is injected as `additionalContext` beside its
 *    result. The agent sees the advice after the fact and steers the next reach; nothing about this
 *    call is repaired.
 * 3. **`off`**: the guard does not run, and the agent hears nothing from it. The destructive tiers
 *    of the native-tools guard ignore this value and deny regardless.
 */
export const GuardValues = [HookMode.Deny, HookMode.Warn, HookMode.Off] as const;

export type GuardValue = (typeof GuardValues)[number];

/**
 * Defines the values a guard admits where what it holds is the developer's call rather than a route
 * the agent can take instead: `ask`, then the three every guard admits.
 *
 * The value `ask` puts the call to the developer as an approval prompt carrying the text `deny`
 * would refuse with. A hook cannot tell a change the developer asked for from one nobody did, so
 * where the decision is theirs to make, a prompt lets the requested change through at their word
 * and still stops the unrequested one.
 */
export const ApprovalGuardValues = [HookMode.Ask, ...GuardValues] as const;

type ApprovalGuardValue = (typeof ApprovalGuardValues)[number];

const GuardMeanings: Record<ApprovalGuardValue, string> = {
  [HookMode.Ask]: 'puts the call to the developer as an approval prompt carrying the same text',
  [HookMode.Deny]: 'blocks the call and names the route that stays inside the rule',
  [HookMode.Off]: 'silences the hook',
  [HookMode.Warn]: 'lets the call through with the same text injected as context',
};

interface GuardMeaningOptions {
  readonly note: string;
  /**
   * The effect of `off` on this guard, for a guard whose `off` does less than silence the hook.
   *
   * @default 'silences the hook'
   */
  readonly offMeaning?: string;
  readonly subject: string;
  readonly values: readonly ApprovalGuardValue[];
}

const guardMeaning = ({
  note,
  offMeaning = GuardMeanings.off,
  subject,
  values,
}: GuardMeaningOptions): string =>
  [
    `${subject} ${values
      .map(value => `\`${value}\` ${value === HookMode.Off ? offMeaning : GuardMeanings[value]}`)
      .join('; ')}.`,
    note,
  ]
    .filter(part => part !== '')
    .join(' ');

const guard = (
  name: string,
  hook: string,
  defaultValue: GuardValue,
  subject: string,
  note = '',
  offMeaning = GuardMeanings.off,
): Override => ({
  default: defaultValue,
  hook,
  kind: OverrideKind.Mode,
  meaning: guardMeaning({ note, offMeaning, subject, values: GuardValues }),
  name,
  values: [...GuardValues],
});

interface ApprovalGuardOptions {
  readonly hook: string;
  readonly name: string;
  readonly note: string;
  readonly subject: string;
}

const approvalGuard = ({ hook, name, note, subject }: ApprovalGuardOptions): Override => ({
  default: HookMode.Ask,
  hook,
  kind: OverrideKind.Mode,
  meaning: guardMeaning({ note, subject, values: ApprovalGuardValues }),
  name,
  values: [...ApprovalGuardValues],
});

/**
 * Defines every environment variable a hook reads, with its default and what each value does.
 *
 * The registry is what the settings validator checks an override against and what the reference
 * page's tables are generated from, so a variable a hook reads without an entry here is caught by
 * the test that scans the hooks rather than by a contributor discovering an undocumented switch.
 */
export const Overrides: readonly Override[] = z.array(OverrideSchema).parse([
  guard(
    'PREFER_NATIVE_TOOLS_MODE',
    'prefer-native-tools.mts',
    'warn',
    'The advisory tiers of the shell-tool guard, which are shell reads and searches and ' +
      'interpreter one-liners:',
    'The destructive tiers — `sed -i`, `perl -i`, and `yarn prettier` or any `yarn prettier:*` ' +
      'script given an argument — deny whatever the mode says.',
  ),
  guard(
    'PREFER_NARROW_LINT_MODE',
    'prefer-narrow-lint.mts',
    'deny',
    'The full-scope lint scripts, which build a type program over a whole workspace:',
  ),
  guard(
    'PREFER_HAIKU_EXPLORE_MODE',
    'prefer-haiku-explore.mts',
    'deny',
    'An Explore subagent spawned on a model other than Haiku:',
  ),
  guard(
    'AGENT_TIER_MODE',
    'agent-tier.mts',
    'deny',
    'A subagent typed general-purpose, claude or nothing, or spawned on a model and effort its ' +
      'type does not admit, or with neither pinned (a worker call above its tier whose prompt ' +
      'ends in # tier-raise-ok is put to the developer to approve instead, unless the ' +
      "developer's latest message named the tier, under the default `AGENT_TIER_RAISE_POLICY`):",
  ),
  {
    default: 'verify',
    hook: 'agent-tier.mts',
    kind: OverrideKind.Policy,
    meaning:
      'What an over-tier `worker` call needs under `AGENT_TIER_MODE=deny`. `verify` lets the ' +
      "call run with no prompt when the developer's latest typed message names the requested " +
      'model and, where it differs from the `worker` pin, the effort as `<effort> effort`, and ' +
      'otherwise behaves as `ask` does; `ask` keeps a marked call (its prompt ends in ' +
      '`# tier-raise-ok`) put to the developer to approve and an unmarked one denied, whatever ' +
      'the developer typed.',
    name: 'AGENT_TIER_RAISE_POLICY',
    values: ['verify', HookMode.Ask],
  },
  guard(
    'DISPATCH_LIMIT_MODE',
    'dispatch-limit.mts',
    'deny',
    'A launch of an agent from the main session once the launches since the last commit have ' +
      'reached the dispatch limit:',
  ),
  guard(
    'RESUME_CEILING_MODE',
    'resume-ceiling.mts',
    'deny',
    'A message from the main session to a subagent whose context is past the resume ceiling:',
  ),
  guard(
    'SPEND_BUDGET_STOP_MODE',
    'spend-budget-stop.mts',
    'deny',
    'A tool call of a subagent that has read more tokens than its budget:',
  ),
  approvalGuard({
    hook: 'bulk-edit-arming.mts',
    name: 'BULK_EDIT_ARMING_MODE',
    note:
      'The default asks rather than denying, because a developer who wants a sweep in a bulk ' +
      'mode has to say so and a hook cannot tell that request from an agent arming the mode ' +
      'itself; `off`, `reset` and `status` never reach it.',
    subject: 'A command running the `bulk-edit` script with `prose` or `code`:',
  }),
  approvalGuard({
    hook: 'gh-api-read-only.mts',
    name: 'GH_API_READ_ONLY_MODE',
    note:
      'A command whose every call is a `gh api` GET with no field or input flag is allowed with ' +
      'no prompt in every mode but `off`, and a command the hook cannot read is always put to ' +
      'the developer. No permission rule allows `gh api`, so under `off` every `gh api` call ' +
      'prompts.',
    subject:
      'A `gh api` call that writes: an explicit `-X`/`--method` other than GET, a field or input ' +
      'flag, or the `graphql` endpoint:',
  }),
  guard(
    'REVIEW_ROUTING_MODE',
    'review-routing.mts',
    'deny',
    'A third-party pull request review skill, invoked by the agent or typed by the developer, ' +
      'whose findings this repository captures for one composed review:',
    'The hook opens a capture for the skill, whose posts are held until the developer types a ' +
      'new prompt. In `deny` a call naming no session to record the capture in is refused, and ' +
      'a typed command is blocked with a message naming pr-reviewing; in `warn` the same text ' +
      'is injected as context for either, so the skill still runs.',
  ),
  {
    default: '<unset>',
    hook: 'review-routing.mts',
    kind: OverrideKind.List,
    meaning:
      'The skill names the review-routing hook never routes, beside its built-in list: unset ' +
      'adds nothing, and a comma-separated list of names adds each one. A plugin prefix is part ' +
      'of the name, so an entry covers only the plugin it names, and the comparison is ' +
      'case-insensitive, so a machine sets its own local review skills in its ' +
      '`.claude/settings.local.json`.',
    name: 'REVIEW_ROUTING_ALLOW',
  },
  guard(
    'REVIEW_WRITE_GATE_MODE',
    'review-write-gate.mts',
    HookMode.Deny,
    'A pull request write through `gh`: a review or review comment whose ' +
      "payload the pull request's ledger has not recorded, while a review-skill capture " +
      'covering the pull request is holding; a reply, comment or edit whose payload ' +
      'that ledger has not recorded; and a reply, comment or edit the ledger records as already ' +
      'posted, which would put a second copy on the pull request, or as still posting or ended ' +
      'with an unknown outcome:',
    'A capture holds posts until the developer types a new prompt. A refused review names ' +
      '`pr-reviewing --code-review=captured`, and a refused reply, comment or edit names the ' +
      'pr-feedback subcommand that formats it, or, for a write still posting or with an unknown ' +
      'outcome, that subcommand and its `--confirmed-absent` flag, for use once the pull ' +
      'request shows the earlier post did not land. A reply, comment or edit the ledger records ' +
      'as failed passes. In `deny` a refused review or review comment is captured for the ' +
      'session. A command comment such as `/reviewing` and every maintenance call pass.',
  ),
  {
    default: HookMode.Hold,
    hook: 'review-procedure.mts',
    kind: OverrideKind.Mode,
    meaning:
      'A `Stop` ending a `pr-reviewing` review that launched a `pr-reviewer` or a ' +
      '`pr-rule-reviewer` or read a pull request diff before every step the skill runs ' +
      'whichever checks are on had run: the review claim (posted as a `/reviewing` comment or ' +
      'recorded as skipped with `review-claim:skip`), a `pr-reviewer` launch, a passing ' +
      "`yarn rules:coverage` check after every reviewer launch for that launch's pull request, " +
      'the compose step, and the defects part, settled by the built-in `code-review`, the ' +
      'composed review or a refused ' +
      'step. A `Stop` while a `pr-reviewer` or a `pr-rule-reviewer` runs in the background ' +
      'passes. `hold` holds the turn, naming the missing steps, and holds it again only after ' +
      'the review records a further step; `off` silences the hook. The default holds rather ' +
      'than advises, because an advised step is one a session can skip.',
    name: 'REVIEW_PROCEDURE_MODE',
    values: [HookMode.Hold, HookMode.Off],
  },
  {
    default: HookMode.Hold,
    hook: 'hindsight-proposal.mts',
    kind: OverrideKind.Mode,
    meaning:
      "A `Stop` whose final reply remarks on the session's own inefficiency (hindsight or " +
      'observed-cost wording outside code, such as "next time" or "would have saved") while the ' +
      'turn since the latest developer prompt neither called `AskUserQuestion` nor ran ' +
      '`improve candidate add`. `hold` holds the turn, quoting the phrase and naming the fix ' +
      'proposal the inefficiency remarks rule asks for; `warn` shows the same text to the ' +
      'developer alone, since a `Stop` hook reaches the session only by holding the turn; `off` ' +
      'silences the hook. A `Stop` the harness is already continuing is never held. The default ' +
      'holds rather than warns, because a remark left without its proposal carries no lesson to ' +
      'the next session.',
    name: 'HINDSIGHT_PROPOSAL_MODE',
    values: [HookMode.Hold, HookMode.Warn, HookMode.Off],
  },
  {
    default: HookMode.Hold,
    hook: 'pr-attention.mts',
    kind: OverrideKind.Mode,
    meaning:
      "The events that run a pull request's state check or deliver the notices other sessions " +
      'left on its branch. `hold` holds a `Stop` in the owner while an open obligation is ' +
      'not deferred, at most twice, and denies once the first write to a branch while a rebase ' +
      'is owed; `warn` shows the same text as advice and holds nothing; `off` silences the hook. ' +
      'Notices are delivered under both `hold` and `warn`.',
    name: 'PR_ATTENTION_MODE',
    values: [HookMode.Hold, HookMode.Warn, HookMode.Off],
  },
  guard(
    'PREFER_CLAUDE_DOCS_MCP_MODE',
    'prefer-claude-docs-mcp.mts',
    'deny',
    'A WebFetch of the Claude Code documentation, which its MCP server answers as text:',
  ),
  guard(
    'WORKTREE_ISOLATION_MODE',
    'worktree-isolation.mts',
    'deny',
    'A Bash call, an Edit or a Write that reaches into another checkout of this repository:',
  ),
  guard(
    'CHECKOUT_SELECTION_MODE',
    'checkout-selection.mts',
    'deny',
    'A Bash call that switches the branch of a primary checkout, that commits, merges, ' +
      'cherry-picks, reverts, applies a patch series or pushes work onto main, or onto any ' +
      'branch after the checkout moved off the branch the session first saw it on:',
    'The main-landing denial holds in every mode but `off`, so the mode moves only the ' +
      'branch-switch denial and the moved-branch denial, which `warn` turns into advice.',
  ),
  guard(
    'PR_CLAIM_GATE_MODE',
    'pr-claim-gate.mts',
    'deny',
    'A `git push`, a `gh api` branch write, a GitHub MCP file tool (`push_files`, ' +
      '`create_or_update_file`, `delete_file`), a pull request branch update ' +
      '(`gh pr update-branch`, `update_pull_request_branch`) or a comment, reply, label change, ' +
      'merge or draft change on a pull request, made through `gh`, the REST API, a GitHub MCP ' +
      'tool or the `pr-feedback` command, where it is a force push to a branch other than main ' +
      'that pins no lease:',
    'The refusal holds only for that force push, whatever sessions are live, so the mode moves ' +
      'nothing else, and `warn` turns the refusal into advice. Any other write passes, with ' +
      'advice naming the owner and the sessions writing to the branch.',
  ),
  guard(
    'MERGE_FEEDBACK_GATE_MODE',
    'merge-feedback-gate.mts',
    'deny',
    'A merge of a pull request, whatever its base, made through `gh pr merge`, the REST merge ' +
      'endpoint, a GraphQL merge or auto-merge mutation or `merge_pull_request`, while feedback ' +
      'on it from anyone still waits on a reply, or whose pull request or feedback cannot be read:',
  ),
  approvalGuard({
    hook: 'draft-ready-gate.mts',
    name: 'DRAFT_READY_GATE_MODE',
    note:
      'The default asks rather than warning or denying, because marking a pull request ready ' +
      'asks for its review and a hook cannot tell a call the developer asked for from one a ' +
      'session made unasked. The latest message the developer typed naming `ready` passes the ' +
      'call with no prompt in every mode, and a call from a subagent never passes that way; ' +
      '`deny` is a machine choosing to have every such call refused.',
    subject:
      'A call that marks a pull request ready for review (an `update_pull_request` call setting ' +
      '`draft` to false, `gh pr ready`, or the GraphQL `markPullRequestReadyForReview` ' +
      'mutation):',
  }),
  guard(
    'PR_RULES_MODE',
    'rule-reminder.mts',
    'deny',
    'The first pull request create or body edit of a session, and its first `AskUserQuestion` ' +
      "call, each held once on the rules that govern it, with a rule's full text, or its " +
      'requirements card where the rule loads when the session starts and the card is complete:',
    'The once-per-subject reminders the hook also gives are advice in every mode.',
    'turns off only that hold',
  ),
  guard(
    'LOCAL_CORPUS_WRITES_MODE',
    'local-corpus-writes.mts',
    'deny',
    'An Edit or a Write to a local file inside a worktree, which the primary checkout alone ' +
      "writes, apart from the worktree's own .claude/settings.local.json:",
  ),
  guard(
    'PROTECT_GENERATED_TREES_MODE',
    'protect-generated-trees.mts',
    'deny',
    'A mutation inside a generated tree:',
    "This is also the Edit route's only escape hatch, since an Edit payload carries no marker " +
      'that could exempt itself.',
  ),
  guard(
    'CHANGE_SCOPE_MODE',
    'change-scope.mts',
    'warn',
    "An edit crossing one of change-scope.md's path rows — a shared library's surface, the " +
      'migration ledger, the auth theme, the API contract — or removing more than ' +
      `${DeletedLineThreshold} lines beyond those it adds:`,
    'The gate never decides for the developer by default, because a hook cannot tell whether the ' +
      'scope was already approved; `deny` is a machine choosing to be held to the rows it checks.',
  ),
  {
    default: HookMode.Warn,
    hook: 'reconcile-review-ledgers.mts',
    kind: OverrideKind.Mode,
    meaning:
      'The reconciliation of stored review ledgers against GitHub: after a `Bash` call or a ' +
      'GitHub review-write tool call that wrote a review, a reply or a comment to a pull ' +
      'request whose ledger is stored, and at session start for a live ledger not reconciled ' +
      'within a day, the hook starts one ' +
      'detached worker that reads GitHub and updates the ledgers. `warn` starts the worker; ' +
      '`off` silences the hook. There is no `deny`, because the hook never blocks: it reads ' +
      'nothing from GitHub itself and returns nothing to the session.',
    name: 'REVIEW_LEDGER_RECONCILE_MODE',
    values: [HookMode.Warn, HookMode.Off],
  },
  {
    default: HookMode.Warn,
    hook: 'spend-budget-record.mts',
    kind: OverrideKind.Mode,
    meaning:
      'The spend tripwire, shared by the `spend-budget-record` and `spend-budget-notice` hooks: ' +
      'a finished subagent that read more tokens or ran longer than its budget is recorded in ' +
      'the session ledger and then put to the dispatching session as context at its next ' +
      'prompt or agent return. `warn` records and ' +
      'notices; `off` silences both hooks. There is no `deny`, because nothing is blocked: the ' +
      'notice asks the session to name the breach in one line and keep working.',
    name: 'SPEND_BUDGET_MODE',
    values: [HookMode.Warn, HookMode.Off],
  },
  {
    default: HookMode.Hold,
    hook: 'design-document-rules.mts',
    kind: OverrideKind.Mode,
    meaning:
      'A write to a design document (a file under `docs/engineering-journal/plans/`, `specs/` or ' +
      '`adr/` other than a record, an audit, a finding, a decision log or a question list, a ' +
      "directory the machine's `design-documents.local.json` names, or the plan file in plan " +
      'mode) and an `ExitPlanMode` call: `hold` denies the call until every rule naming `plan`, ' +
      'every rule the paths and workspaces the document names select, and every rule naming ' +
      '`fence` its code blocks select, has been read this session, as far as the units the write ' +
      'changes can break it, less a rule about a programming language that no code block is in. ' +
      'A write that creates a plan, a spec or a decision record is also told where the ' +
      'templates sit. `warn` names each of those ' +
      'rules once as context and holds nothing, leaving a rule that a notice cuts to fit the ' +
      'context limit for a later notice; `off` silences the hook. An `Edit` or `MultiEdit` that ' +
      'changes checkbox markers and nothing else is never held, and neither is one whose every ' +
      'edit stays inside one checklist item, ticked or reworded, adding no further list item, ' +
      'heading, code fence or file tree, and neither is one that changes prose alone, whose ' +
      'original and replacement sit outside every fenced block, file tree and table and carry ' +
      'none. The default holds rather than advises, because an advised rule is one a session can ' +
      'skip.',
    name: 'DESIGN_DOCUMENT_RULES_MODE',
    values: [HookMode.Hold, HookMode.Warn, HookMode.Off],
  },
  approvalGuard({
    hook: 'docs-additions.mts',
    name: 'DOCS_ADDITIONS_MODE',
    note:
      'The default asks rather than warning or denying, because the marker makes an addition the ' +
      'author’s call and a hook cannot tell an addition the developer asked for from one nobody ' +
      'did; `deny` is a machine choosing to have every addition refused.',
    subject:
      'A write adding a page, a heading or a line to a document an `additions: closed` marker ' +
      'holds:',
  }),
  guard(
    'LOCAL_VERIFYING_GATE_MODE',
    'local-verifying-gate.mts',
    'warn',
    'A `git push` whose tree no local-verifying run has recorded:',
    'The gate runs no checker of its own — it compares the content the push would send against ' +
      'the tree the last local-verifying run covered, so `warn` is the default: a deliberate ' +
      'work-in-progress push is the common case and a hook cannot see the intent. The two texts ' +
      'differ here, unlike every other guard: `deny` names local-verifying as the run that ' +
      'clears it, and `warn` is a report that asks for no run — no checker runs on the strength ' +
      'of it.',
  ),
  guard(
    'COMMIT_ATTRIBUTION_MODE',
    'commit-attribution.mts',
    'deny',
    'A `git commit` whose command carries a co-author trailer naming an AI coding tool:',
    'The hook reads only the message the command carries, and it holds where the commit-msg hook ' +
      'does not: under `--no-verify`, which skips every git hook.',
  ),
  guard(
    'DOC_DEBT_COMMIT_GATE_MODE',
    'doc-debt-commit-gate.mts',
    'deny',
    "A `git commit`, from the main thread or a subagent, carrying a file the session's doc-debt " +
      'ledger holds lines for in this checkout:',
    "A subagent's denial tells it to leave the commit to the session that dispatched it. Debt on " +
      'a file the commit does not carry never holds it, since commits land piece by piece while ' +
      'background agents still hold other files; a git failure lets the commit through.',
  ),
  guard(
    'NO_VERIFY_GUARD_MODE',
    'no-verify-guard.mts',
    'warn',
    'A `git commit` or `git push` carrying `--no-verify`, which skips the husky hook and the ' +
      '`checks.config.mts` cells it runs:',
    "A commit's `-n` counts; a push's `-n` is `--dry-run` and does not. A `git commit` or " +
      '`git push` run with a `CHECKS=off` assignment is denied in every mode but `off`, unless ' +
      'the command ends with `# checks-off-ok`.',
  ),
  {
    default: HookMode.Warn,
    hook: 'missing-install.mts',
    kind: OverrideKind.Policy,
    meaning:
      'What the session is told after a Bash command fails naming a package that did not ' +
      'resolve, or one whose lookup reached the worktree fence. `warn` hands it a notice that a ' +
      'missing or stale install is the likely cause, and to run `yarn install` and re-run the ' +
      'command before reporting a failure; `off` silences the hook. The command has already ' +
      'failed, so there is nothing to deny.',
    name: 'MISSING_INSTALL_MODE',
    values: [HookMode.Warn, HookMode.Off],
  },
  {
    default: HookMode.Off,
    hook: 'run-hook.mts',
    kind: OverrideKind.Policy,
    meaning:
      'Whether a bulk edit is running, and whose it is. `code` is a sweep whose agents write ' +
      'code and are refused prose: the write gate holds no write on a rule and the per-write ' +
      'check runner is skipped, while the gate still refuses prose under `PROSE DEFERRED` and ' +
      'the doc-debt ledger write still runs so the parent sweeps the debt after. `prose` is ' +
      'a sweep whose agents are the prose authors: the gate, the check runner and the ledger ' +
      'write are all skipped, since nothing is deferred to a parent. Every other hook, the lint ' +
      'delta and the doc-debt commit gate included, still runs. `off` runs every hook.',
    name: 'BULK_EDIT_MODE',
    values: [HookMode.Off, HookMode.Code, HookMode.Prose],
  },
  {
    default: '<the OS temp dir>/claude-bulk-edit',
    hook: 'run-hook.mts',
    kind: OverrideKind.Path,
    meaning:
      'Where the bulk edit markers live, one file per checkout named for its root, written by ' +
      '`bulk-edit` and read by the hook dispatcher before it decides. A marker holds `code` or ' +
      '`prose` and outranks `BULK_EDIT_MODE` in its checkout, so a sweep sets the mode for one ' +
      'checkout while the settings environment is shared by every checkout on the machine. A ' +
      'test sets it so its runs never share state with a real session; nothing else does.',
    name: 'BULK_EDIT_STATE_DIR',
  },
  {
    default: HookMode.Keep,
    hook: 'session-sentinels.mts',
    kind: OverrideKind.Policy,
    meaning:
      'What a compaction does to the record of which write-only rules were read this session. ' +
      '`keep` carries it across, so a rule read before the compaction is never held on again in ' +
      'the session and the summary the compaction wrote is trusted to have kept what the rule ' +
      'said; `reset` clears it, so the next write a rule holds on is held until the rule is read ' +
      'again, on the grounds that the text left the context with the compaction.',
    name: 'WRITE_SCOPE_COMPACTION_MODE',
    values: [HookMode.Keep, HookMode.Reset],
  },
  {
    default: HookMode.Warn,
    hook: 'write-scope-reminder.mts',
    kind: OverrideKind.Policy,
    meaning:
      'What the end of a turn says about a file a shell command changed, which no write gate ' +
      'saw. `warn` names, once per file and rule, each such file with the rules a write of its ' +
      'change would have been held on and the context never read, in the notice file the main ' +
      "context's Stop block points to and in a finishing subagent's `doc-debt-report` block; " +
      '`off` leaves them out. The report never denies a tool call.',
    name: 'SHELL_WRITE_REPORT_MODE',
    values: [HookMode.Warn, HookMode.Off],
  },
  {
    default: '/tmp/claude-rule-reminders',
    hook: 'rule-reminder.mts',
    kind: OverrideKind.Path,
    meaning:
      'Where the once-per-subject sentinels live, beside the once-per-session hold sentinels for ' +
      'the rules a pull request is held on, cleared when the context is compacted so each ' +
      'subject is named, and each hold shown, again. A test sets it so its runs never share ' +
      'state with a real session; nothing else does.',
    name: 'RULE_REMINDER_STATE_DIR',
    resetsOnCompaction: true,
  },
  {
    default: '<the OS temp dir>/claude-local-verifying-marks',
    hook: 'local-verifying-gate.mts',
    kind: OverrideKind.Path,
    meaning:
      'Where the marks live: one file per checkout, naming the working tree and the commit tree ' +
      'the last local-verifying run covered, written by the local-verifying skill and read ' +
      'before a push. A test sets it so its runs never share state with a real session; nothing ' +
      'else does.',
    name: 'LOCAL_VERIFYING_MARKS_STATE_DIR',
  },
  {
    default: '<the OS temp dir>/claude-repeated-edits',
    hook: 'repeated-edit-nudge.mts',
    kind: OverrideKind.Path,
    meaning:
      'Where the per-replacement counts live, one file per session and replacement text, so the ' +
      'hook speaks on the sixth edit that writes the same replacement and never again for it. A ' +
      'test sets it so its runs never share state with a real session; nothing else does.',
    name: 'REPEATED_EDIT_STATE_DIR',
  },
  {
    default: '<the OS temp dir>/claude-pr-feedback-reminder',
    hook: 'pr-feedback-reminder.mts',
    kind: OverrideKind.Path,
    meaning:
      'Where the per-session markers live, one file per session whose prompts have named a pull ' +
      'request, so a later prompt about its feedback is reminded without naming it again. A test ' +
      'sets it so its runs never share state with a real session; nothing else does.',
    name: 'PR_FEEDBACK_REMINDER_STATE_DIR',
  },
  {
    default: '<the OS temp dir>/claude-after-push',
    hook: 'after-push.mts',
    kind: OverrideKind.Path,
    meaning:
      'Where the per-session claims live, one file per pull request item the hook has already ' +
      'named, so each item is raised once per session after a push. A test sets it so its runs ' +
      'never share state with a real session; nothing else does.',
    name: 'AFTER_PUSH_STATE_DIR',
  },
  {
    default: '<the OS temp dir>/claude-parity-reminders',
    hook: 'parity-sync-reminder.mts',
    kind: OverrideKind.Path,
    meaning:
      'Where the once-per-sync-group sentinels live, cleared when the context is compacted so ' +
      'each group is named again. A test sets it so its runs never share state with a real ' +
      'session; nothing else does.',
    name: 'PARITY_REMINDER_STATE_DIR',
    resetsOnCompaction: true,
  },
  {
    default: '<the OS temp dir>/claude-write-scope-reminders',
    hook: 'write-scope-reminder.mts',
    kind: OverrideKind.Path,
    meaning:
      'Where the once-per-rule sentinels live, so a write-only rule is counted once per session ' +
      'rather than on every write, and cleared when the context is compacted so it is counted ' +
      'again. A test sets it so its runs never share state with a real session; nothing else ' +
      'does.',
    name: 'WRITE_SCOPE_REMINDER_STATE_DIR',
    resetsOnCompaction: true,
  },
  {
    default: '<the OS temp dir>/claude-change-scope',
    hook: 'change-scope.mts',
    kind: OverrideKind.Path,
    meaning:
      'Where the once-per-row sentinels live, the deletion row keeping one per file, beside ' +
      'review-scope.mts keeping one per pull request whose diff read it handed the selection. ' +
      'Cleared when the context is compacted, so each row is reported again. A test sets it so ' +
      'its runs never share state with a real session; nothing else does.',
    name: 'CHANGE_SCOPE_STATE_DIR',
    resetsOnCompaction: true,
  },
  {
    default: '<the OS temp dir>/claude-review-procedure',
    hook: 'review-procedure.mts',
    kind: OverrideKind.Path,
    meaning:
      "Where the per-session ledger of a `pr-reviewing` review's steps lives, written as the " +
      'main agent takes each step and read at Stop, and by review-scope.mts to stay silent while ' +
      'a review is open. A test sets it so its runs never share state with a real session; ' +
      'nothing else does.',
    name: 'REVIEW_PROCEDURE_STATE_DIR',
  },
  {
    default: '<the OS temp dir>/claude-review-captures',
    hook: 'review-write-gate.mts',
    kind: OverrideKind.Path,
    meaning:
      'Where the per-session captures of review posts the review-write gate refused in `deny` ' +
      'live, one file per pull request, so nothing a refused review found is lost. A test sets ' +
      'it so its runs never share state with a real session; nothing else does.',
    name: 'REVIEW_CAPTURES_STATE_DIR',
  },
  {
    default: '<the OS temp dir>/claude-touched-checkouts',
    hook: 'record-touched-checkout.mts',
    kind: OverrideKind.Path,
    meaning:
      'Where the per-session ledger of touched checkouts and written files lives, written after ' +
      'each edit and read by the check runner at Stop, beside what the last Stop pass reported ' +
      'without holding, which the next prompt hands to the agent. A test sets it so its runs ' +
      'never share state with a real session; nothing else does.',
    name: 'TOUCHED_CHECKOUTS_STATE_DIR',
  },
  {
    default: '<the OS temp dir>/claude-session-ledger',
    hook: 'record-session.mts',
    kind: OverrideKind.Path,
    meaning:
      'Where the session ledger lives — one entry per session naming the checkout and branch it ' +
      'is working in, registered at SessionStart, re-stamped at Stop and closed at SessionEnd, ' +
      'so `yarn workspace @tooling/agents sessions` can say which session owns a branch. A test ' +
      'sets it so its runs never share state with a real session; nothing else does.',
    name: 'SESSION_LEDGER_STATE_DIR',
  },
  {
    default: '<the OS temp dir>/claude-checkout-selection',
    hook: 'checkout-selection.mts',
    kind: OverrideKind.Path,
    meaning:
      'Where the per-session record of the branch each checkout was first seen on lives, read ' +
      'before a commit or push to report drift. A test sets it so its runs never share state ' +
      'with a real session; nothing else does.',
    name: 'CHECKOUT_SELECTION_STATE_DIR',
  },
]);

/**
 * Defines the variables the harness sets for a hook, which a hook reads but nobody overrides.
 *
 * Setting one by hand breaks the hooks that read it to find the checkout.
 */
export const HarnessProvided = [
  'CLAUDE_PROJECT_DIR',
  'CLAUDE_ENV_FILE',
  'CLAUDE_CODE_SESSION_ID',
] as const;

/**
 * Defines the variables Claude Code reads as its own settings, which a script reads to learn a
 * limit the harness enforces and which no hook treats as a switch.
 */
export const SettingsProvided = ['CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS'] as const;

/**
 * Defines the variables the operating system hands every process, which a hook reads to learn what
 * the machine has installed and which no hook treats as a switch.
 */
export const SystemProvided = ['PATH'] as const;

/**
 * Defines the variables yarn sets for every script it runs, which a hook reads and no hook treats
 * as a switch.
 *
 * Yarn sets `INIT_CWD` to the directory it was invoked from, so the variable names where the
 * command started rather than the script's own directory.
 */
export const PackageManagerProvided = ['INIT_CWD'] as const;
