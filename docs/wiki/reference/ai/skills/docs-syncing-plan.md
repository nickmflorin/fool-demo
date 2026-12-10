# docs-syncing-plan

The `docs-syncing-plan` skill brings what a committed plan records as done up to date, and
reorganizes the issues that track it, so that no item and no issue is left partly done. It writes
from a full report, which [docs-plan-status](./docs-plan-status.md) produces, and never rewrites an
item: a change to what the plan intends is `docs-revising-plan`'s.

## Sections

1. [How a Verdict Is Confirmed](#how-a-verdict-is-confirmed): the second read before an edit
2. [The Edits a Sync Makes](#the-edits-a-sync-makes): what each confirmed outcome writes, and the
   audit that refuses anything else
3. [Reorganizing a Partly Done Issue](#reorganizing-a-partly-done-issue): the batch of GitHub writes
   and the plan references it repoints

The commands and their order are in the skill's own instructions at
`.claude/skills/docs-syncing-plan/SKILL.md`. The report and the sync run one command,
`yarn workspace @tooling/agents docs-syncing-plan`, whose `sync` mode refuses a run that was not
reported with `--full`, and one whose proposed verdicts are not the ones the refuting read was
handed. A `--page` filter that selects no work page is refused.

## How a Verdict Is Confirmed

A judge's `done` or `partial` verdict is a proposal. In a full run, a second run of the
`plan-item-judge` agent, in refute mode, tries to break each proposal, and the sync writes it only
where that run fails and the verdict names the pull request that landed the work. A verdict is held
rather than written where any of these holds, and the report names the reason:

- the refuting read refuted it
- no commit on the base names a pull request the verdict cites, so work in an open pull request, or
  in one closed without merging, is never written
- a partial verdict names no landed or no remaining part

## The Edits a Sync Makes

The sync makes these edits and no other, each only on an item whose state is still the state it was
judged in:

| Outcome                     | Edit                                                                           |
| --------------------------- | ------------------------------------------------------------------------------ |
| A confirmed tick            | The box is ticked, with a dated note naming the pull request                   |
| A confirmed partial         | The item is split into a ticked landed item and an open remaining item         |
| Superseded                  | A dated `Superseded` sub-item names what replaced the item                     |
| A tick that no longer holds | A dated `No longer holds` sub-item, with the box left ticked                   |
| A status cell that drifted  | A phase table cell holding a bare status is rewritten to the status it derives |

A split keeps the original text verbatim, in a plain sub-item of the remaining item, so the plan
still shows what the item first asked for:

```markdown
- [x] The exporter writes CSV. (2026-11-29: landed in #<pull request>)
- [ ] The exporter writes XLSX.
  - Split 2026-11-29 from: The exporter writes CSV and XLSX.
```

An older `Partly landed` sub-item is still read as marking the item partly landed, and the split
that a later sync makes of that item drops it. A narrative status and a stale Today statement are
reported for a hand edit.

### The Edit Audit

The sync audits its own edit before writing, and the `audit` mode runs the same check over the
working tree's edits to the plan, the hand edits included. The audit admits a tick only with a dated
landing note naming a pull request, and a split only in the shape above, with the original text
preserved verbatim, one ticked item and one unticked item. It refuses every other rewrite, removal
or untick of an item, and a refused sync writes no page.

## Reorganizing a Partly Done Issue

The report proposes, for each open issue whose work is partly done, that the original is narrowed to
what landed and closed, and that its remainder moves into one or more new issues, each with its
title, body, template and milestone. The proposal maps every acceptance criterion of the original to
the narrowed issue or to a new one, so nothing of the original concept is dropped, and it lists the
plan references to repoint: the phase's `lands as issue` sentence, its phase table row, the roadmap
and the sequencing diagram.

An issue an open pull request is set to close, or whose remainder that pull request covers, is
flagged and never split, since the pull request will settle it. The report also proposes issues for
the open items no open issue covers.

The skill writes to GitHub only on the developer's word, and writes every approved change as one
batch: the narrowed bodies and closures, the new issues, and the proposed issues. It then repoints
the plan's references to the numbers GitHub assigned, and runs the edit audit again.
