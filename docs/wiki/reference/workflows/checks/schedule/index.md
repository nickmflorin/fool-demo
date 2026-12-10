# Check Schedule

This page describes which checks run at each boundary a change crosses (after an edit, at the end of
an agent's turn, at a commit and at a push), in which posture, and what narrows each command check
to what changed.

Five neighboring pages cover the rest of the schedule:

- **[What the Affected Scope Reaches](affected.md)**: how a changed file is traced to the workspaces
  whose checks it runs, and where the two commands that trace it differ
- **[Check Schedule Runs](runs.md)**: what each posture does to a finding, what each check runs, and
  how the ledger, a local file and an agent-held file change what is checked
- **[Check Schedule Trade-Offs](tradeoffs.md)**: what each invocation costs, why the defaults are
  what they are, and worked configurations
- **[Hooks](../../../ai/settings/hooks/index.md)**: the Claude Code hook that runs the three session
  triggers
- **[Git Hooks](../../git-hooks/index.md)**: the git hooks that run the other two triggers

The local-verifying skill is not one of the schedule's triggers: it plans its own checks, and
[its reference](../../../ai/skills/local-verifying.md) describes them.

## The Settings

The schedule is two files of one shape, keyed by check. `checks.config.mts` at the repository root
is committed and holds an entry for every check, and each entry's `on` maps a trigger to the posture
the check takes there; a trigger an entry leaves out of `on` is off for that check.
`checks.config.local.mts` at the root of the main checkout is gitignored by the `*.local.*` pattern
and holds only the entries one machine changes:

```typescript
// checks.config.local.mts: this machine runs the reached suites before a push.
import type { CheckOverrides } from '@tooling/agents/public-surface-types/check-schedule';

export default {
  checks: { test: { on: { 'at-push': 'block' } } },
} satisfies CheckOverrides;
```

An entry holds up to three keys:

1. **`on`**: the posture the check takes at each trigger it admits, on every entry
2. **`scope`**: what a command check runs over, on the two checks that admit a choice of scope
3. **`members`**: the repository validators that take a posture of their own, on `validators` alone

Every entry point reads the pair the same way: the Claude Code hooks, `.husky/pre-commit`,
`.husky/pre-push` and the local-verifying skill, which reads each check's scope and no posture. A
worktree has no copy of the local file, so the loader reads the main checkout's, which it finds from
the `.git` file the worktree carries. Both files import types alone, so the git hooks read them in a
checkout with no install.

A posture a check does not admit, a trigger a check does not admit, a scope a check does not admit,
a key from the trigger-first shape the files took before, and a per-machine file that fails to load
are each reported and leave the setting at its other layer's value, so a typo never wedges a turn or
a commit. A committed file that fails to load throws instead, since the checkout then has no
schedule to run. These environment variables remain, and none is a setting:

| Variable              | Effect                                                                                               |
| --------------------- | ---------------------------------------------------------------------------------------------------- |
| `CHECKS=off`          | Turns every cell off for one invocation: one commit, one push, one hook run, one local-verifying run |
| `CHECKS_LOCAL_CONFIG` | Reads the per-machine file from another path, so a test never reads the developer's own              |

`CHECKS=off` is never a way around a check that failed, refused or ran slowly:
[Verification Commands](../../../../practices/workflow/verification-commands.md#a-failed-check-is-never-a-reason-to-skip-the-checks)
admits it only for a bulk-sweep skill's own commit step, for an operation the developer names, and
for the `integration-batch` skill's own commits, pushes and rebases.

## The Checks and the Triggers

The schedule holds the checks below and a fixed set of triggers. A cell exists only where a check
admits the trigger, so asking for a typecheck after an edit is a rejected setting rather than an
option. The table is generated from the check catalog and its descriptions in
`tooling/monorepo/src/config/checks.mts`, so a check added to the catalog has a row and a row exists
only for a check in the catalog. `yarn docs:check-schedule` rewrites the tables of this page, and
`yarn docs:check-schedule:check` fails when any differs from its source:

<!-- generated: checks-and-triggers -->

| Check          | What it runs                                                                                                                | Admits                                     |
| -------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `prettier`     | Prettier over the files ESLint does not format                                                                              | `after-edit`, `at-stop`, `at-commit`       |
| `eslint`       | The type-free ESLint tier, fixer included                                                                                   | `after-edit`, `at-stop`, `at-commit`       |
| `eslint-typed` | The whole ESLint configuration, type-aware rules and fixers                                                                 | `at-commit`                                |
| `cspell`       | The spelling sweep                                                                                                          | `after-edit`, `at-stop`, `at-commit`       |
| `jsdoc`        | The JSDoc shape check                                                                                                       | `after-edit`, `at-stop`, `at-commit`       |
| `rule-cards`   | The requirements card files of the rules a commit changes, regenerated and re-staged                                        | `at-commit`                                |
| `rule-diff`    | A model pass over the diff against the requirements of the rules it enforces, a breach reported with the requirement quoted | `at-subagent-stop`, `at-stop`, `at-commit` |
| `validators`   | Every repository validator                                                                                                  | `at-commit`, `at-push`                     |
| `typecheck`    | local-verifying's planned typechecks, of each program the change enters                                                     | `at-commit`, `at-push`                     |
| `test`         | local-verifying's planned suites, the specs the change reaches with coverage over it                                        | `at-commit`, `at-push`                     |

<!-- /generated -->

The triggers are named for when they fire:

- **`after-edit`**: once the `Edit`, `Write` or `MultiEdit` tool has produced a file, over that
  file.
  - Once the after-edit checkers have rewritten the file, the hook also starts a detached background
    judgment of it for `rule-diff`, so its verdict is stored before `Stop`, `SubagentStop` or a
    commit asks for it. The start needs `rule-diff` on at one of those three triggers, `claude` on
    the path, and a rule with a `model` entry that governs the file, and it happens even where every
    `after-edit` cell is off. `RuleDiffBackgroundStarts` caps how many start in an hour, past which
    an edit starts no judgment and a later trigger settles the file.
- **`at-subagent-stop`**: when a subagent is about to finish, over the files that subagent wrote
  that still differ from `HEAD`. Only `rule-diff` admits it, and a hold reaches the subagent as its
  next instruction, so the subagent fixes its own breaches. The run waits up to
  `RuleDiffSubagentStopWaitMs` for a background judgment, whether one already in flight or one it
  starts through [a hand-off](#the-hand-off-to-a-background-worker).
- **`at-stop`**: when the turn is about to end, over the session's own changed set, which holds the
  files the session wrote, as the touched-checkout ledger recorded them, that still differ from
  `HEAD` or are untracked. A file a developer left dirty under an editor is not in it, so a `fix`
  cell never rewrites a file the session did not write. The order the checkers run and report in is
  `runTarget`'s, in `tooling/agents/src/checks/run-target.mts`.
  - `rule-diff` reads each file's blob before the rewriters run, so a verdict stored for the text
    the agent wrote still answers for the rewritten file. It waits up to `RuleDiffStopWaitMs` for a
    background judgment, whether one already in flight or one it starts through
    [a hand-off](#the-hand-off-to-a-background-worker), settling each file on its own so one slow
    file does not use up another's wait, and leaves a judgment that has not landed by then running.
- **`at-commit`**: in `.husky/pre-commit`, over the staged files, for every commit whoever makes it.
  A `fix` cell re-stages what it rewrote. Under a pathspec commit (`git commit -- <paths>`) that
  re-stage lands in the temporary index git commits from, so the commit carries the fixed text and
  the real index keeps the text from before the fix; `.husky/post-commit` then runs the runner's
  `after-commit` step, which puts each such entry back to `HEAD`. That step is no trigger and takes
  no cell.
  - `rule-diff` reads each staged file's working-tree text against `HEAD`, after the `fix` cells
    have rewritten it, rather than the index. It reuses each stored verdict, and where a live
    background judgment holds a file it waits for that judgment, at most the worker's lifetime plus
    a slack, and takes its verdict once it lands. A file with neither is judged by the commit itself
    under the call's full timeout, so a commit made just after an edit never lands without a
    judgment, and a file whose diff cannot be read is withheld and noted, never recorded as a pass.
- **`at-push`**: in `.husky/pre-push`, over the change the pushed branch carries, which `typecheck`
  and `test` hand to the local-verifying skill to plan and run.

None of the triggers is the moment the text is written, and no cell can be: what shapes the text
before it exists is the rule corpus, per _What the Schedule Is Not_ below.

The validators are admitted at neither `after-edit` nor `at-stop`, because those two triggers exist
to make the agent fix what it writes as it writes it. A validator runs where someone asks for it.

A check run on request has no schedule. The local-verifying skill runs when asked, plans every check
from the branch's change itself, always runs `validators`, and runs `api-structure` where its scope
selects it. The rest is the commands
[Verification Commands](../../../../practices/workflow/verification-commands.md) names, run when
someone asks.

### The Hand-Off to a Background Worker

At `at-stop` and `at-subagent-stop`, `rule-diff` hands the files with no stored verdict and no run
in flight to detached background workers, each of which takes a batch of up to
`RuleDiffHandOffBatchSize` files. One hand-off starts at most `RuleDiffHandOffMaxWorkers` workers,
so it takes at most the product of the two, and it answers with the paths it handed off. The hook
then waits for those files' verdicts, up to the trigger's wait. What the run does with a handed-off
file depends on what the file has:

- **A stored verdict**: the run collects it
- **A live run and no verdict at the end of the wait**: the run reports the file as still running,
  and the judgment keeps going within the worker's lifetime, storing its verdict for the next `Stop`
  or the commit
- **Neither at the end of the wait**: the run notes the file as not judged and leaves it to the
  commit, although a worker that has yet to claim the file may still judge it

The run judges a file inside the hook, within the same wait, where the hand-off did not take it:
`claude` is not on the path, starting the hand-off throws, the file lies past the files one hand-off
takes, or the worker for its batch did not start, which the launcher reads from the spawn returning
no process id, and the files of such a worker are not counted as handed off. Each worker a hand-off
launches counts as one start toward `RuleDiffBackgroundStarts`, and the hourly cap never refuses a
hand-off. A commit hands nothing off: it judges a file with neither a verdict nor a live run itself,
inside the hook, with no deadline but the call's own timeout, `RuleDiffTimeoutMs`.

## The Scope

A file check takes its files from the trigger, so it has no scope: the one edited file after an
edit, the session's written files at `Stop`, the staged files at a commit. A command check runs over
the tree, and where it is admitted and on, its **scope** decides whether what changed runs it. A
scope never adds a trigger: a check runs only where it is admitted and on, and the scope decides
only whether it runs there. Each command check admits only some scopes:

| Scope        | Where admitted and on, the check runs when                                                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `unfiltered` | Always, over the whole repository, whatever changed                                                                                                          |
| `affected`   | A workspace it covers is among those local-verifying's `reached` command lists                                                                               |
| `paths`      | A changed path matches an input the check declares for any change, or a path added, deleted or turned into a symlink matches one it declares for those alone |

Each command check admits some of those scopes and takes one by default. The table below is
generated from the scopes each check admits and from the scope the committed `checks.config.mts`
gives it:

<!-- generated: command-scopes -->

| Check        | Admits       | Committed default | What it reads                                                                |
| ------------ | ------------ | ----------------- | ---------------------------------------------------------------------------- |
| `validators` | `unfiltered` | `unfiltered`      | Nothing                                                                      |
| `typecheck`  | `affected`   | `affected`        | The owners of non-comment changes and the importers of a changed declaration |
| `test`       | `affected`   | `affected`        | The typechecked workspaces and those whose suites read a non-comment change  |

<!-- /generated -->

### What the Affected Scope Reaches

The `affected` scope is the local-verifying skill's selection, and how it traces a changed file to
the workspaces a check runs over is [What the Affected Scope Reaches](affected.md).

### Naming a Scope

An entry names a `scope` only where its check admits more than one, which is `api-structure` alone.
A scope neither file names is the check's first admitted one, and `local-verifying` applies a
check's scope as the hooks do:

```typescript
// checks.config.local.mts: this machine runs the api's structure validator at every commit.
export default {
  checks: { 'api-structure': { scope: 'unfiltered' } },
} satisfies CheckOverrides;
```

```typescript
export default {
  checks: {
    // Error: `typecheck` admits `affected` alone, so its entry declares no `scope` key.
    typecheck: { scope: 'affected' },
  },
} satisfies CheckOverrides;
```

## The Validators' Members

The repository validators are one check, and `members` lets a machine give one of them a posture of
its own. A member takes the validators check's posture at a trigger unless its own `on` names that
trigger, in either file:

```typescript
// checks.config.local.mts: this machine runs rules:check, and only rules:check, at every commit.
export default {
  checks: {
    validators: { members: { 'rules:check': { on: { 'at-commit': 'block' } } } },
  },
} satisfies CheckOverrides;
```

At a git trigger the members on there run as one command per posture they take, each naming its
members, such as `yarn workspace @tooling/agents validators rules:check`; where every member takes
the one posture, the command names none and runs them all. The validators cell in a resolved row is
the most holding posture any member takes, so a row read alone still shows the check on. The
local-verifying skill runs every member.

## The Conditions

A cell at `at-push`, the only trigger with a pull request to read, may carry a condition beside its
posture: the cell is then an object, `{ posture, when }`, in place of the posture alone. The one
condition is `ready-pull-request`, and a cell set as a posture alone runs whenever that posture
says:

```typescript
// checks.config.local.mts: this machine runs the validators at a push to a ready pull request.
export default {
  checks: { validators: { on: { 'at-push': { posture: 'block', when: 'ready-pull-request' } } } },
} satisfies CheckOverrides;
```

```typescript
// checks.config.local.mts: this machine runs the suites at a push to any branch, draft or not.
export default {
  checks: { test: { on: { 'at-push': 'block' } } },
} satisfies CheckOverrides;
```

- **Ready**: the cell runs where a pushed branch has a pull request that is open and not a draft,
  which `pullRequestIsReady` in `tooling/github/src/pull-requests/references.mts` asks GitHub for,
  branch by branch
- **Not ready**: a draft, a branch with no pull request, and a lookup GitHub does not answer each
  skip the cell, and the push prints which cells were skipped and why
- **Merged**: a cell is replaced whole, so a per-machine posture alone drops the committed
  condition, and a machine that wants to keep it restates the object

```typescript
export default {
  checks: {
    // Error: a condition is set at `at-push` alone, so `at-commit` takes a posture alone.
    typecheck: { on: { 'at-commit': { posture: 'block', when: 'ready-pull-request' } } },
  },
} satisfies CheckOverrides;
```

## What Starts a Local Verification

A pull request skill can start a local verification before it pushes, and the
`verification.localVerification` key of the check config says whether it does so on its own. The
setting is keyed by the action being done, never by a skill, because skills call other skills.
`verification` sits beside `checks` in either file and holds `localVerification` and, beside it,
[`fanOut`](#what-a-warranted-fan-out-does). The setting is separate from the `on` cells, which say
when the check runner runs a check at a git or session trigger. `localVerification` has two keys,
and each takes one of three policies:

- **`addressing-feedback`**: answering the feedback on a pull request, a self-review's included
- **`fixing-ci`**: fixing a pull request's failing checks

| Policy | What the skill does before its push                                                                              |
| ------ | ---------------------------------------------------------------------------------------------------------------- |
| `off`  | Starts no verification, and pushes                                                                               |
| `ask`  | Asks the developer whether to verify first                                                                       |
| `run`  | Verifies before its push, and pushes only on a `PASSING` verdict, or where the verification's own process breaks |

The committed `checks.config.mts` sets both actions to `run`. An action that neither file sets
resolves to `off`. A machine overrides one action in its own file, and the loader that merges the
per-machine file merges this key action by action:

```typescript
// checks.config.local.mts: this machine asks before verifying a feedback push.
export default {
  verification: { localVerification: { 'addressing-feedback': 'ask' } },
} satisfies CheckOverrides;
```

A wrong workflow name, action name or policy in either file is reported and ignored, so the action
keeps its other layer's value, and `CHECKS=off` resolves every action to `off`.

The setting governs what a skill starts on its own, whoever invoked the skill and however the
session reached it. For both actions, one order decides whether a verification runs:

1. **A request not to verify skips it, whatever the setting**: the developer's words ("don't
   verify", "skip verification" or the like), or `--no-verify` in self-review mode. The skill pushes
   without a checker run.
2. **A request to verify verifies, whatever the setting**: the developer's words ("verify", "make it
   green" or the like), or `--verify` in self-review mode.
3. **Otherwise the action's setting decides**, as the policy table above sets out.

A request that carries both a request to verify and a request not to is put to the developer once. A
skill reads its resolved value with
`yarn workspace @tooling/agents local-verifying start-policy <action>`, which
[the local-verifying reference](../../../ai/skills/local-verifying.md#running-the-script-directly)
describes.

### What a Warranted Fan-Out Does

The `verification.fanOut` key says what a session does when a local verification's plan lists a
warranted fan-out past three workspaces, which is a run past the workspaces holding the branch's
changed files. It takes one of two values:

| Value    | Question put | Runs                                                  | Workspaces past the narrow set                    |
| -------- | ------------ | ----------------------------------------------------- | ------------------------------------------------- |
| `ask`    | Yes          | The fan-out, once confirmed                           | Presented with the cause and the narrow set       |
| `narrow` | No           | The narrow set, its `related` runs and the validators | Left to CI, named with the edit that planned them |

Under `narrow`, the session and the `local-verifier` agent still run the related runs and validators
that run unasked, and start nothing past the narrow set. The committed `checks.config.mts` sets
`ask`, and a machine sets `narrow` in its own file:

```typescript
// checks.config.local.mts: this machine runs the narrow set and leaves a fan-out to CI.
export default {
  verification: { fanOut: 'narrow' },
} satisfies CheckOverrides;
```

- **Resolution**: the setting resolves as the local file, then the committed file, then `ask`, and
  `CHECKS=off` resolves it to `ask`
- **A wrong value**: a value that is neither `ask` nor `narrow` is reported and ignored, so the
  setting keeps its other layer's value, as a wrong `localVerification` policy does
- **A request for the breadth**: a developer's request that names it, such as `local-verifying all`,
  runs the fan-out under either value
- **What it leaves alone**: whether a verification starts, and the loop's other stops, which are an
  expensive check's fourth run, a slow check's repeat, the time budget and a failure two fixes did
  not move

A skill reads the resolved value with
`yarn workspace @tooling/agents local-verifying fan-out-policy`, which takes no argument, prints
`ask` or `narrow` and exits 0. The stop the setting governs is described in
[the local-verifying reference](../../../ai/skills/local-verifying.md#when-the-loop-stops-to-ask).

## What Happens After a Push

The settings that decide what a session does after its own push, such as watching the CI run,
addressing unanswered review feedback and resolving a conflict with the base, are not part of the
check config. They are the `afterPush` key of `pr-workflow.config.mts`, overridden by a machine in
`pr-workflow.config.local.mts`, and [After a Push](../../../../practices/workflow/after-push.md)
argues them.

## The Defaults

The table below is generated from the committed `checks.config.mts`. It lists, for each trigger, the
checks that are on and the posture each takes:

<!-- generated: trigger-defaults -->

| Trigger            | On by default                                                                                                              |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `after-edit`       | `prettier` at `fix`                                                                                                        |
| `at-subagent-stop` | `rule-diff` at `block`                                                                                                     |
| `at-stop`          | `prettier`, `eslint`, `cspell` and `jsdoc` at `fix`; `rule-diff` at `block`                                                |
| `at-commit`        | `prettier`, `eslint`, `eslint-typed`, `cspell`, `jsdoc` and `rule-cards` at `fix`; `rule-diff` and `validators` at `block` |
| `at-push`          | `typecheck` at `block`                                                                                                     |

<!-- /generated -->

Several defaults are off or conditional, each for a reason:

- **`rule-cards`**: runs only at a commit, after Prettier has rewritten the staged rule bodies, so a
  card is always cut from the final body. It regenerates and re-stages the card file of each staged
  committed rule, and removes the card of a rule that was deleted or no longer holds writes. It
  never builds the whole corpus, because that would stage cards for another rule's unstaged edit,
  and it refuses a commit whose rule is also partly staged rather than stage a card for text the
  commit does not carry. `rules:build:check` in CI is the backstop.

- **`eslint-typed`**: fixes at a commit, over the staged files. A type-aware rule such as
  `larder/no-finite-set-branching` is one the untyped `eslint` cell cannot see, and CI fails a
  finding on a changed line, so a commit that skips it costs a full CI round. Building the type
  program adds to each commit's time and reads each compiled library's `dist/`, so a commit in a
  checkout whose `dist/` is unbuilt or stale is refused until `yarn libs:compile:fast` runs.
- **`typecheck`**: blocks a push to a pull request open for review, and skips a draft or a branch
  with no pull request. A push to a ready pull request starts CI and notifies its reviewers, while a
  draft, which CI skips, is where a work-in-progress push belongs. It hands its work to the
  local-verifying skill, so it runs only the typechecks the change reaches, and skips any the ledger
  already holds a pass for. A machine turns it off in its own file.
- **`test`**: off at a push, because the suites are the slowest check and CI runs every suite on the
  pushed branch. A machine turns it on in its own file.
- **`validators`**: off as a whole at a commit and at a push, because the local-verifying skill
  always runs it and CI's `static` job runs every validator. A member whose own entry turns it on
  runs anyway: `docs:structure:check` blocks a commit, because it measures only the markdown the
  branch changed against the pull request's base, so its finding names a section the change added to
  or worsened.

The committed `checks.config.mts` states every one of those defaults, with `trustLedger` on.

## The Postures

[Check Schedule Runs](runs.md#the-postures) describes what each posture does to a finding, and where
a finding that holds nothing goes.

## What Each Check Is

[Check Schedule Runs](runs.md#what-each-check-is) describes what each check runs.

## The Ledger Leaves Nothing Checked Twice

[Check Schedule Runs](runs.md#the-ledger-leaves-nothing-checked-twice) describes how `at-stop` and
`at-commit` read and write the local-verifying ledger.

## Local Files Are Checked and Never Held

[Check Schedule Runs](runs.md#local-files-are-checked-and-never-held) describes how a local file is
checked without any finding in it holding the turn.

## Machine-Written State Is Never Checked

<!-- illustrative-paths: .store/.data.local -->

The check runner never checks a file inside `.store/.data.local/` or `.cache/` after an edit or at
`Stop`, and never lists one in the local-files report. No person authors what either directory
holds, so a formatter or a spelling sweep has nothing to correct there. A direct `cspell lint` skips
them too: the CSpell ignore list in `cspell.config.mts` names `.store/.data.local/`, and
`useGitignore` skips `.cache/` because `.gitignore` lists it.

## A File a Running Agent Holds Is Checked and Never Held

[Check Schedule Runs](runs.md#a-file-a-running-agent-holds-is-checked-and-never-held) describes how
`Stop` checks the files of a running agent without holding the turn on them.

## Every Checker a Commit Runs Has a CI Step

CI runs a superset of the checks that run locally, counted by checker rather than by script or cell,
per
[CI Runs a Superset of What Runs Locally](../../../../practices/monorepo/guardrails/ci-superset.md).
The two sides share checkers and nothing else: CI never runs the check runner and never reads
`checks.config.mts`, and each step runs its checker over a scope CI sets for itself. That scope can
differ from a commit's, as CSpell's does: a commit checks every word in the files it stages, and CI
fails a pull request only on a word in a line it changed. Every checker a commit can run has a step:

| Checker         | The CI step that runs it                                                                    |
| --------------- | ------------------------------------------------------------------------------------------- |
| `prettier`      | Each job's lint action runs the workspace's `prettier`; `static` runs `prettier:root`       |
| `eslint`        | Each job's lint action runs the workspace's `eslint`; `static` runs `eslint:root`           |
| `eslint` (warn) | The lint action fails a pull request on a non-exempt warning on a changed line              |
| `cspell`        | `static` runs CSpell over the changed files, and fails on an unknown word in a changed line |
| `jsdoc`         | `static` runs `yarn jsdoc:changed` against the pull request's base                          |
| `api-structure` | `api` runs `yarn workspace api validate:structure`                                          |

`static` also runs every repository validator, `rules:check` among them.

The lint action's warning gate is the CI form of the lint delta that `local-verifying` runs. On a
pull request it runs the `@tooling/agents` `lint-delta` script over ESLint's report, which prints
the blocking warnings and writes the changed-lines document. It then renders the report into the job
summary, and the publish step (`annotate --no-listing --fail-on-changed-lines --changed-lines`) is
the gate: it fails the job on a warning on a line the document lists unless a rule exempt on changed
lines reports it, and a warning on any other line never blocks. The `static` job's spelling step
decides a changed line the same way, from a document that `@tooling/agents`' `changed-lines` script
writes for the files CSpell checked, so a paragraph a pull request only reflowed or moved never
fails the spelling check. [The ESLint Formatter](../../../workspaces/tooling/eslint/formatter.md)
describes the rendering.

The `eslint` cell asks the same question of a warning on a changed line. A warning from a rule
exempt on changed lines stays reported, with the note
`<path>: N warning(s) from rules exempt on changed lines, left reported`, and holds neither the turn
nor the commit.
[Rules Exempt on Changed Lines](../../../workspaces/tooling/eslint/index.md#rules-exempt-on-changed-lines)
describes the list and why it exists.

## What the Schedule Is Not

Nothing in it dictates how code is written; it decides what runs after code was written. Three
session hooks fire around a write, and only the first fires before the text exists:

1. **`PreToolUse` on the write.** `rule-reminder.mts` and `write-scope-reminder.mts` put the
   governing rules in front of the write, the second holding it until they are read. They are the
   only mechanisms that can shape text before it is produced.
2. **`PostToolUse` on the one file.** The check runner formats the file with Prettier by default,
   runs the `edit-safe` tier where a machine turns ESLint on after an edit, and starts the
   background `rule-diff` judgment of the file. That is not write-time, but it is the closest thing
   after it.
3. **`SubagentStop`, `Stop`, and then the commit.** The check runner fixes what a tool resolves, and
   catches whatever the first two missed.

A hand-resolved finding handed back at `Stop` or at a commit is a defect in the writing, never the
intended path. Not running a check is no permission to write code that fails one, and the schedule
softens nothing there.

## Content

### What Belongs Here

This page describes how the schedule behaves: its settings, its checks and triggers, its scopes, the
defaults, and what CI does to each check.

### What Does Not

Seven neighboring subjects have pages of their own:

| Not this                                                                        | It goes here instead                                                             |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| What a check costs, why a default sits where it does, and worked configurations | [Check Schedule Trade-Offs](tradeoffs.md)                                        |
| The postures, each check, the ledger, and how local and agent-held files run    | [Check Schedule Runs](runs.md)                                                   |
| The hook switches that are not checks                                           | [Hook Overrides](../../../ai/settings/hooks/overrides.md)                        |
| The Claude Code hook's registration and its file set                            | [Hooks](../../../ai/settings/hooks/index.md)                                     |
| What the git hooks run and how they hide uncommitted work                       | [Git Hooks](../../git-hooks/index.md)                                            |
| Which ESLint rules each tier holds, and how a tier is derived                   | [@tooling/eslint](../../../workspaces/tooling/eslint/index.md)                   |
| Which commands run on request, and on whose initiative                          | [Verification Commands](../../../../practices/workflow/verification-commands.md) |
