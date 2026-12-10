---
name: docs-plan-status
description: >-
  Report where a committed plan stands, judged against current origin/main and the open and draft
  pull requests: what is done and left, the open items no issue covers, the issues and pull requests
  the plan never names, the done but unticked work, the status lines to sync, the issues to file or
  reorganize, and what to work on next. Use when the developer says "what is left in the plan",
  "where does the plan stand", "what is next in the plan", "is the plan up to date", "audit the
  plan", or invokes /docs-plan-status. It is read-only: it edits no page and writes nothing to
  GitHub. Writing the report's verdicts into the plan, and the issue reorganization it proposes, are
  docs-syncing-plan.
argument-hint: '<plan path> [left|report] [--full] [--page <phase or page>]'
---

# Reporting a Plan's Status

This skill reports where a plan stands and changes nothing. A script reads everything a script can
read (the pages, the code at the base and GitHub), one `plan-analyst` agent judges what needs
reading, and a full run adds `plan-item-judge` agents that judge items against the code. What an
item must say to be judged is `.claude/skills/docs-writing-design/references/task-lists.md`. The
diagram shows each depth and who runs each step:

```text
left:          facts ──► report
               script    script
report:        facts ──► analyse ──► report
               script    agent       script
report --full: facts ──► judge ──► refute ──► analyse ──► report
               script    agents    agents     agent       script
```

## Depths of a Report

The depth decides how much is judged, and so what the report can claim:

| Depth           | Judges                                                         | Agents                                 |
| --------------- | -------------------------------------------------------------- | -------------------------------------- |
| `left`          | Nothing: the checkboxes, pull requests and issues as they read | None                                   |
| `report`        | Related work, issue coverage, issue splits and next work       | One `plan-analyst`                     |
| `report --full` | The above, and every unticked item against the code            | One judge per batch, refuters, analyst |

A question with a countable answer, such as "how many items remain in phase 4", takes `left`. The
default is `report`, which trusts the checkboxes and says so in its header, so done but unticked
work shows only in a full run. Take `--full` where the developer asks whether the boxes are right,
or where the report is for a sync, since `docs-syncing-plan` accepts only a full run.

## 1. Fetch the Base and Name It

Every command below runs from the repository root, with `<plan>` as the plan's path under
`docs/engineering-journal/plans/`. Fetch the base, and name it in the first reply:

```bash
git fetch origin main
yarn workspace @tooling/agents docs-syncing-plan left <plan>
```

`left` prints its report and stops there. The options below narrow any mode:

| Option                          | Effect                                                                                      |
| ------------------------------- | ------------------------------------------------------------------------------------------- |
| `--base <ref>`                  | Judges against another base, `origin/main` by default                                       |
| `--page <phase or page>`        | Narrows to a phase number or a page, and repeats                                            |
| `--ticked <suspect\|all\|none>` | In a full run, which ticked items are judged: `suspect`, the default, names a path now gone |

## 2. Run the Report Until It Asks for No Agent

`<run>` is an absolute path to a new directory outside the repository. Run the report, adding
`--full` for a full run, and run it again with the same `--run` after each set of agents it names
has reported:

```bash
yarn workspace @tooling/agents docs-syncing-plan report <plan> --run <run>
yarn workspace @tooling/agents docs-syncing-plan report <plan> --run <run> --full
```

Each run prints its next step, and the step names the agents to launch:

1. **Judge briefs**, in a full run only: launch one `plan-item-judge` per brief, all in one message,
   each with the prompt `Mode: judge. Read <brief path> and follow it.` and no model, since the
   definition pins it. Where a full run lists more than 15 briefs, say so with the count and offer
   to narrow by `--page` before launching.
2. **Refute briefs**, in a full run only: launch one `plan-item-judge` per brief, all in one
   message, with `model="opus"`, `effort="medium"` and the prompt
   `Mode: refute. Read <brief path> and follow it.`
3. **The analysis brief**: launch one `plan-analyst` with the prompt
   `Read <brief path> and follow it.` and no model, since the definition pins it. The run prints the
   fallback report beside this step, without the analyst's judgments.
4. **No agent**: the report is final, written to `<run>/report.md` and printed.

A brief whose verdict file is missing or refused is listed again on the next run, and is launched
again. A stale analysis, one written before the issues or pull requests on GitHub changed, is
refused with the run's other verdicts kept, so launch the analyst again on the refreshed brief.

## 3. Reuse a Run

A run directory is reused for a later question about the same plan, so a second question launches no
new judges:

- **Verdicts stay valid while the base commit is unchanged**, and the GitHub facts are read again on
  each run.
- **A moved base is refused**, so pass a new `--run` directory.
- **`--full` never deepens a quick run**, so a full report on a plan with a quick run needs a new
  `--run` directory.

## 4. Relay the Report

Relay the report's summary, name `<run>/report.md`, and keep its sections in their order: the counts
by phase, what is done but unticked and what is partly done (full runs only), what is left, the
related open pull requests, the open items no open issue covers, the issues no page names, the
unlinked issues and pull requests judged related, the status lines and statements to sync, the
issues to file or reorganize, next work, and any gap a verdict left.

The report counts work only once it is on the base, so work in an open or draft pull request is
reported with its base and never as done. Where the report says the candidate pool or the issue
search was capped, repeat that line.

## What This Skill Refuses

This skill changes no file and writes nothing to GitHub. Each neighboring request belongs to another
skill:

| Request                                                                  | Skill                |
| ------------------------------------------------------------------------ | -------------------- |
| Ticking or splitting items, rewriting a status cell, filing an issue     | `docs-syncing-plan`  |
| Narrowing, closing or splitting an issue the report proposes reorganized | `docs-syncing-plan`  |
| Checking an edit to a plan's pages, the script's `audit` mode            | `docs-syncing-plan`  |
| Changing what the plan intends, or an item the report finds superseded   | `docs-revising-plan` |
