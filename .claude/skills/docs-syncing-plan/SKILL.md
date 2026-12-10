---
name: docs-syncing-plan
description:
  Write a full plan report's confirmed verdicts into a committed plan's pages (ticks, splits of
  partly done items, dated sub-items and status cells), and carry out the issue reorganization the
  report proposes as one batch on the developer's word, then repoint the plan at the new issues. Use
  when the developer says "sync the plan", "tick what shipped", "update the plan status", "split the
  partly done items", "reorganize the plan's issues", "file the issues the report proposed", or
  invokes /docs-syncing-plan. It never ticks work that sits only in an open pull request, never
  rewrites an item, and writes nothing to GitHub without the developer's word. Reporting where a
  plan stands is docs-plan-status, and changing what a plan intends is docs-revising-plan.
argument-hint: '<plan path> [--run <dir>] [--page <phase or page>]'
---

# Syncing a Plan

This skill changes only what a plan records as done, judged against the code, and the issues that
track it. It consumes a full report, which `docs-plan-status` produces, and leaves nothing partial:
a partly done item is split into a landed item and a remaining one, and a partly done issue is
narrowed and closed with its remainder moved to new issues. What an item must say to be judged is
`.claude/skills/docs-writing-design/references/task-lists.md`, and which edit belongs to which skill
is `.claude/skills/docs-writing-design/references/lifecycle.md`. The diagram shows the steps and who
runs each:

```text
report --full ──► sync ──► format ──► audit ──► GitHub batch ──► repoint ──► audit
  (reporting)     script   prettier   script    on the word      session     script
```

## 1. Get a Full Report

`sync` refuses a quick run, so the report it reads is a full one. Where the session already holds a
full run of the plan in a `<run>` directory, run its report again with the same `--run`: the
verdicts are reused while the base commit is unchanged, and a moved base is refused. A `--page`
filter that selects no work page is refused too. Otherwise run `docs-plan-status` with `--full` in a
new `<run>` directory, through to the step that asks for no agent:

```bash
yarn workspace @tooling/agents docs-syncing-plan report <plan> --run <run> --full
```

Relay the report's summary and name `<run>/report.md` before any edit.

## 2. Choose the Checkout

Choose the checkout per `.rule-library/workflow/checkout-selection.md`, since the edits never land
on `main`.

## 3. Write the Verdicts Into the Pages

Run the sync over the same run directory:

```bash
yarn workspace @tooling/agents docs-syncing-plan sync <plan> --run <run>
```

The script writes no page where a proposed tick, partial or stale item differs from what the
refuting agents were handed, or where they were never handed it. Run the report in step 1 again with
the same `<run>`, and the agents it asks for, then sync.

The script edits only an item whose state is still the state it was judged in, and lists every other
item it skipped. It makes these edits and no other:

| Outcome                     | Edit                                                                                   |
| --------------------------- | -------------------------------------------------------------------------------------- |
| A confirmed tick            | The box is ticked, with a `(<date>: landed in #<pull request>)` note                   |
| A confirmed partial         | The item is split into a ticked landed item and an open remaining item, as shown below |
| Superseded                  | A dated `Superseded` sub-item names what replaced the item                             |
| A tick that no longer holds | A dated `No longer holds` sub-item, with the box left ticked                           |
| A status cell that drifted  | A phase table cell holding a bare status is rewritten to the status its page derives   |

A split keeps the original text verbatim under the remaining item, and drops an older
`Partly landed` sub-item the item carried:

```markdown
- [x] The exporter writes CSV. (2026-11-29: landed in #<pull request>)
- [ ] The exporter writes XLSX.
  - Split 2026-11-29 from: The exporter writes CSV and XLSX.
```

A tick or a partial is held rather than written in three cases, and the report names each: the
refuting read refuted it, no commit on the base names a pull request the verdict cites, or the
verdict names no landed or remaining part. So work in an open pull request, or in one closed without
merging, is never written. Where a read that decides this fails, the script prints the failure and
writes nothing. Before writing, the script audits its own edit, and refuses the whole edit, writing
no page, where it would rewrite, remove or untick an item in any other shape.

## 4. Format and Correct by Hand

1. Format the pages the script names with `yarn exec prettier-write <pages>`, then read `git diff`.
2. Correct by hand each stale Today statement and narrative status the report lists, changing only
   what is false.
3. Check every edit against the base, the script's and the hand edits alike:

   ```bash
   yarn workspace @tooling/agents docs-syncing-plan audit <plan> --base <ref>
   ```

## 5. Reorganize the Issues on the Developer's Word

The report's `Issues to Reorganize` and `Open Items No Open Issue Covers` sections propose GitHub
writes, and nothing is written until the developer approves them. Put the whole set to the developer
as one batch, and on the word write it as one batch:

- **A split issue**: edit the original's body to the narrowed text the report gives and close it as
  completed, then file each new issue the report lists for its remainder.
- **A proposed issue**: file it for the open items it covers.
- **Every filed issue** goes through `mcp__github__issue_write`, from the template the report names
  under `.github/ISSUE_TEMPLATE/`, with the milestone it names.
- **A flagged issue** is never split: an open pull request is set to close it, or covers what is
  left, so the report names that pull request and the issue stays as it is.

Before writing, read each issue the batch splits once more, and flag it instead where an open pull
request now closes it or covers its remainder. The report maps each acceptance criterion of a split
issue to the narrowed original or to a new issue, and the batch drops none.

## 6. Repoint the Plan

Once the batch is written, repoint each plan reference the report lists to the issue number GitHub
assigned: a phase's `lands as issue` sentence, its phase table row, the roadmap and the sequencing
diagram. Format the pages, and run the audit in step 4 again.

## Rules for a Sync

- Never tick a box the script left unticked, and never hand an agent a page to explore.
- Work in an open or draft pull request is reported with its base, and never ticked or split off as
  landed.
- Never rewrite an item, a decision, a phase's design or the roadmap beyond the repointing in
  step 6. Where the report finds an item superseded, an item the judge called `non-code`, or a
  design the code no longer matches, list it for `docs-revising-plan`, which amends the plan on the
  developer's word in a run of its own.
