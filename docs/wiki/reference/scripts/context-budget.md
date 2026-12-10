# Context Budget Scripts

The context budget is what the rule corpus costs a session, in tokens. Three scripts measure it: one
reports the figures, one records them in the ledger, and one compares two checkouts.

Setting `enabled: false` in `context-budget.config.yaml` stops all three commands alike: the report
and the record warn and return without measuring, leaving the ledger untouched, and the comparison
reports nothing where the head checkout's file sets it.

## `context-budget:report`

The script measures what the rule corpus costs a session and prints the figures. It is a report: it
writes nothing and fails nothing.

```bash
yarn context-budget:report              # measure and report, writing nothing
yarn context-budget:report --verbose    # plus a per-file listing of the always-on and universal tiers
```

It never writes `context-budget.ledger.yaml`. A figure that differs from the committed ledger is
reported, since the ledger is recorded on `main` alone and a branch that moved the corpus is
expected to disagree with it. A limit set in `context-budget.config.yaml` that a figure passes is
printed as a warning. Whether every rule is measured at all is checked by `rules:reach:check`.

The full reference is
[workspaces/tooling/agents/context-budget.md](../workspaces/tooling/agents/context-budget.md), and
what the measurements mean is [ai/context-budget.md](../ai/context-budget.md).

## `context-budget:record`

The script makes the same run and writes the figures to `context-budget.ledger.yaml`.

```bash
yarn context-budget:record
```

It is the ledger's one writer, run by the `Context Ledger` workflow on `main` each weekday `main`
moved to decide whether the committed ledger needs a rewrite.

## `context-budget:compare`

The script measures two checkouts and prints one line per figure that differs between them, or
nothing when every figure agrees. It reads neither checkout's committed ledger, and writes nothing
unless `--markdown-out` names a path.

```bash
yarn context-budget:compare <base-checkout> <head-checkout>
yarn context-budget:compare --markdown-out <path> <base-checkout> <head-checkout>
```

CI's `static` job runs it across a pull request's fork point and head to post the pull request's
budget deltas as a comment, which is why the two arguments are directories rather than refs: the job
fetches each commit into a throwaway worktree, and the comparison reads only the corpus in each.

`--markdown-out` writes the deltas to that path as the table the pull request comment posts. Stdout
is unaffected and stays the aligned plain text a terminal reads, so the one run that feeds the
comment also feeds the job's log.
