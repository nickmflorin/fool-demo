# Context Budget Checker

This page covers running the context budget checker and reading what a run reports. The budget is a
report, and the one figure anything fails on is `plan-tier`, which `yarn rules:check` holds to its
limit.

What the measurements mean (which files land in which tier, why `per-file-type` is the figure worth
bounding and how the file types are derived) is
[ai/context-budget.md](../../../ai/context-budget.md). The two files at the repository root, with
every key each accepts, are on [Context Budget Files](./context-budget-files.md), and how the ledger
reaches `main` and pull requests is on [Context Ledger Workflow](./context-ledger-workflow.md).

## Running the Checker

The checker's commands are scripts of `@tooling/agents`, and each one is run from the repository
root:

```bash
yarn context-budget:report                    # measure and report; writes nothing
yarn context-budget:record                    # the same, writing the ledger
yarn context-budget:report --verbose          # either, plus the two floor tiers file by file
yarn context-budget:compare <base> <head>     # the figures that differ between two checkouts
yarn context-budget:compare --markdown-out …  # ...and write the comment's table to that path too
yarn rules:reach:check                        # fail on a scoped rule no path reaches
```

### Reporting and Recording the Budget

`yarn context-budget:report` and `yarn context-budget:record` both run
`src/context-budget/scripts/context-budget-report/exec.mts`, and `--record` and `--verbose` are its
only arguments. It reads no environment variables, and the repository it measures is the one the
script lives in.

The budget commands fail on no figure. Both exit zero whatever they measure, and a crash on an
unreadable or invalid `context-budget.config.yaml` is the one way either exits otherwise. A limit
the file sets that a figure passes is printed as a warning line, and a figure that differs from the
committed ledger is printed and fails nothing, because the committed ledger is recorded on `main`
alone and a branch that moved the corpus is expected to disagree with it. The one limit anything
acts on is `plan-tier`, and the failure is `yarn rules:check`'s rather than the budget commands', as
[A Limit Warns, and `plan-tier` Fails `rules:check`](./context-budget-files.md#a-limit-warns-and-plan-tier-fails-rulescheck)
sets out.

The two commands differ only in what they write, and `--verbose` adds to either:

- **`yarn context-budget:report`**: the local loop. It prints the figures, any limit they pass, and
  how they differ from the committed ledger, and leaves the ledger as it is, so a run for the
  numbers alone never leaves a rewrite in the working tree to discard.
- **`yarn context-budget:record`**: the ledger's writer. The `Context Ledger` workflow is the one
  place it runs, as
  [How the Ledger Reaches `main`](./context-ledger-workflow.md#how-the-ledger-reaches-main) sets
  out.
- **`--verbose`**: one more line per rule in the always-on and universal tiers, with that rule's own
  token count. It answers the question the summary cannot: which file is responsible for a floor
  that moved.

CI's `static` job runs `yarn context-budget:report` on every pull request whose commits touch the
rule corpus, and on every dispatch, so the corpus is measured whether or not anybody ran it locally.

### Checking That Every Rule Is Measured

`yarn rules:reach:check` is the one check the budget's figures depend on. A representative path is
the file path the checker derives from a scoped rule's globs to stand for one file type, and the
check fails on a scoped rule that no representative path reaches, because such a rule is left out of
every per-file-type figure and a recorded ledger would be silently low. It is
`src/rules/validation/validate-reach/exec.mts`, and
[A Scoped Rule No Representative Path Reaches](#a-scoped-rule-no-representative-path-reaches) shows
its message. CI's `static` job runs it beside `rules:check`, where a failure stops the job, and the
local `validators` check runs it too.

### Comparing Two Checkouts

`yarn context-budget:compare` reads two trees and writes no ledger. It is
`src/context-budget/scripts/context-compare/exec.mts`, given two checkout directories, and it prints
one line per figure that differs between them (`head` against `base`), or nothing when every figure
agrees. Neither checkout's committed ledger enters the answer: the corpus each holds is measured as
it stands, which is what lets CI compare a pull request against the commit it forked from whether or
not either side's ledger is current. The head's policy decides whether the comparison runs at all,
so `enabled: false` on the head reports nothing.

`--markdown-out` writes the same deltas to that path as the table
[the pull request comment posts](./context-ledger-workflow.md#the-pull-request-comment), carrying
what each figure was, what it is, and how far it moved in tokens and as a proportion of its former
self. It is a second destination rather than a different output (stdout stays the aligned plain text
either way), so CI posts the table and logs the lines from one measurement of each tree rather than
two.

## What a Run Reports

The budget commands exit zero whatever they measure, so a run's findings are lines to read rather
than failures to clear. Two of them can fail something, each through a validator of its own rather
than the budget command: a passed `plan-tier` limit fails `yarn rules:check`, and an unreached rule
fails `yarn rules:reach:check`. A run reports three things:

1. **A Limit a Figure Passes**: a warning line, and a `rules:check` failure for `plan-tier`
2. **A Scoped Rule No Representative Path Reaches**: a warning, and a `rules:reach:check` failure
3. **A Stale Ledger**: the figures that moved, which fail nothing

### A Limit a Figure Passes

The warning names the measurement, the measured value and the limit:

```text
always-on: ~10412 tokens passes the limit of 10000 set in context-budget.config.yaml.
```

The line prints identically in `report` and `record`, and the run still ends with its success line.
A passed `plan-tier` limit is also a `yarn rules:check` failure, which names the tier's total and
the limit, and asks for `plan` to come off a rule that does not bind a design decision or for the
limit to be raised with what the addition buys. The fix is removing something or raising the limit
deliberately, and never compressing rule prose to satisfy a number.

### A Scoped Rule No Representative Path Reaches

The per-file-type maximum was measured _without_ a rule no representative path reaches, so every
figure the run printed or recorded is silently low. The report prints a warning naming the unreached
rules and `yarn rules:reach:check`, and exits zero. The failure belongs to that command, which CI's
`static` job and the local `validators` check run:

```text
.rule-library/braces.md: no representative path reaches it, so the per-file-type figures
are measured without it
1 rule(s) the context budget cannot measure. Extend the derivation in `representativePaths()` in
`tooling/agents/src/context-budget/measure.mts` until each glob yields a path it matches.
```

A brace glob is a shape the derivation cannot turn into a path, and the derivation is
[ai/context-budget.md → How the File Types Are Derived](../../../ai/context-budget.md#how-the-file-types-are-derived).

### A Stale Ledger

A stale ledger is never a failure. The run exits zero and names every figure that moved. A report
run leaves the file as it is, and a recording run rewrites it, which on `main` the workflow
[How the Ledger Reaches `main`](./context-ledger-workflow.md#how-the-ledger-reaches-main) describes
carries into a pull request:

```text
context-budget.ledger.yaml does not match the measurement, and was left as it is:
  per-file-type                           89313 →  90104
  module.spec.tsx                         71617 →  72408
```

File types are compared on `scoped-tokens` rather than on what a turn pays, because the floor is
charged to every type identically: comparing the totals would answer a rule promoted into the
always-on tier with one line per file type in the corpus, burying the `per-turn-floor` line that
says what actually changed.

A committed ledger the schema rejects is reported as a stale ledger too, rather than thrown. A
ledger written before a change to the ledger's own shape reaches that report legitimately, and a
stack trace would bury the figures the run measured.
