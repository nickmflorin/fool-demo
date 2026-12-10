# The Check Runner

The `check-runner` hook is one hook registered at two triggers, and the argument names which. Its
module in `tooling/agents/src/checks/hooks/check-runner/` reads the schedule through the
`Repository` model's `checkSettings` method (`checks.config.mts` with the machine's
`checks.config.local.mts` applied over it, as
[Check Schedule](../../../workflows/checks/schedule/index.md) describes), resolves the file set for
the trigger, and dispatches to one adapter per checker under `tooling/agents/src/checks/families/`.
The git hooks reach the same adapters for the commit and push triggers, through
`tooling/agents/src/checks/scripts/run-checks/`:

```text
tooling/agents/src/checks/
├── families/        # one adapter per checker, and the outcome shape every adapter returns
├── hooks/           # the check runner, the no-verify guard and the stop report
├── scripts/         # the git boundary runner, the validators, the root-scope command and the
│                    # schedule page generator
└── run-target.mts   # runs every scheduled checker over one checkout's files
```

The check runner's folder holds the trigger, the file set and the output, and the folder `families/`
holds the ESLint, Prettier, CSpell and JSDoc adapters it dispatches to. Which checker formats which
file, and the order the checkers run in, are `runTarget`'s, in `run-target.mts`; what each adapter
reads and rewrites is its own run function's (`runEslint`, `runPrettier`, `runJsdoc`).

## The Check Runner's File Set

After an edit it is the one file the payload names, resolved against the launch checkout, and
checked only when the checkout it sits in is a checkout of this repository. At `Stop` it is the
files the ledger recorded the session writing, kept where they still differ from `HEAD` or are
untracked in their checkout, existing files only. The intersection is what makes the sweep the
session's: the working tree's whole difference would take in a file a developer has dirty under an
editor buffer and a file another tool left untracked, and a `fix` posture would rewrite both; the
ledger alone would take in a file the session wrote and has since committed. A session the ledger
has no writes for sweeps nothing. The checkouts are the one containing the payload's `cwd`, then
every one the ledger recorded for the session, and the launch checkout only when neither names one.

A second target follows at `Stop`: the local files the session wrote, which the first target never
holds, since git reports no ignored file as changed. A local file is one git ignores and does not
track whose name, or the name of a directory above it, holds `.local.` or ends in `.local`, or that
sits under a directory named `local`. They run at the `at-stop` cells with every check but Prettier
lowered to `warn`, and never through the ledger. An edit to a local file is checked the same way, at
the `after-edit` cells lowered alike, and never holds the turn either;
[Check Schedule Runs](../../../workflows/checks/schedule/runs.md#local-files-are-checked-and-never-held)
holds the lowering.

## The Check Runner's Output

A posture of `fix` or `block` hands every finding to the agent with the turn held: `decision: block`
on both events, carrying the findings, the checker's procedure and whatever was rewritten. What
holds nothing (a `warn` cell's findings, a rewrite, a note) is `additionalContext` after an edit,
beside the tool result, and a `systemMessage` at `Stop`, because `additionalContext` there would
continue the conversation.

### The Stop Message and the Full Report

Claude Code shows a `systemMessage` to the developer alone, so the `Stop` message is one line per
check with every note in full, and the runner saves the full report in the session's ledger, where
`stop-report.mts` hands it to the agent with the next prompt. A report the agent has already been
given, in a hold's reason or with an earlier prompt, is not handed over again.

### The Local Files' Block of the Report

What the local files' target found, rewrote and noted comes last in the full report, under a heading
of its own, and never holds the turn; a checker that throws there becomes a note in that block.

### A Schedule Value the Cell Does Not Admit

A schedule value the cell does not admit is reported as a note, and the cell keeps the other
settings file's value, or is off where neither sets it.

### The Loop Guard at Stop

`stop_hook_active` is the loop guard at `Stop`: a `Stop` the harness is already continuing runs and
rewrites as usual and reports what it found without holding.
