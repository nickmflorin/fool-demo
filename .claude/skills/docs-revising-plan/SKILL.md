---
name: docs-revising-plan
description:
  Amend a committed plan under docs/engineering-journal/plans/ to record a decision the developer
  made that changes what the plan intends for work not yet landed, through a closed list of
  operations (add a phase, change or drop an unlanded phase, add, replace or remove an unlanded
  item, record or reverse a decision, add an optional part, re-sequence, split or merge phases),
  rewriting the affected pages to the current design and adding one dated line to the plan's
  amendment log. Use when the developer says "add a phase to the plan", "change the plan", "update
  the plan with this decision", "record D4 in the plan", "split phase 3", "drop that item", "the
  plan should say", or invokes /docs-revising-plan. It never reports progress, which is
  docs-plan-status, never ticks or splits an item, which is docs-syncing-plan, never rewrites landed
  work, and never edits a spec, an ADR or a spike.
argument-hint: '<plan path> [<the decision to record>]'
---

# Revising a Plan

An amendment records a developer's decision that changes what a plan intends. The pages it reaches
are rewritten to show the current design, and the plan's amendment log keeps the history in one
dated line, so the plan never narrates its old design beside the new one. What an amendment may and
may not change is [lifecycle.md](../docs-writing-design/references/lifecycle.md), and the references
this skill reads sit in `.claude/skills/docs-writing-design/references/`.

```text
the decision ──► classify the operation ──► find what has landed ──► rewrite the pages ──► log ──► report
  developer           session                     session              session or agent    session
```

## 1. Settle the Decision and the Checkout

The source of an amendment is a decision the developer made in the session, or one already recorded
as decided in the plan's `decisions.md`. A change the session thinks the plan needs, with no such
decision behind it, is put to the developer first, and nothing is amended until it is answered.

Choose the checkout per `.rule-library/workflow/checkout-selection.md`, since nothing is written on
`main`.

## 2. Classify the Operation

An amendment is one or more of these operations, and a change that is none of them is not an
amendment:

| Operation                               | What it rewrites                                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Add a phase                             | A new phase page, the phase table, the sequencing diagram, the roadmap where one exists           |
| Change or drop an unlanded phase        | The phase page, or its removal, and every row and node that names it                              |
| Add, replace or remove an unlanded item | The phase page's `Done When` list, with a replaced item rewritten in place                        |
| Record or reverse a decision            | The decision's section in `decisions.md`, its heading's status, and each phase that depends on it |
| Add an optional part                    | The part, copied from `docs-writing-plan/templates/parts/`, and the index's `Sections` list       |
| Re-sequence                             | Each phase's `Depends On`, the phase table, the sequencing diagram, the roadmap where one exists  |
| Split or merge phases                   | The phase pages, renumbered as `naming.md` sets, and every row, node and link that names them     |

A change so large that most of the plan's phases are rewritten is a new plan instead: hand it to
`docs-writing-plan`, with a `supersedes` line in the new plan's `## Related Plans`.

A correction of a statement that was already wrong the day the plan was written, made before anyone
acted on it, is not an amendment either. This skill makes it in place, with no log line.

## 3. Find What Has Landed

Landed work is never rewritten. List the plan's items and their state first:

```bash
yarn workspace @tooling/agents docs-syncing-plan left <plan>
```

A ticked item, an item with a `Partly landed` sub-item, and a phase whose status is `Done` have
landed, in whole or in part. An operation that would rewrite one of them changes only what has not
landed: an item that landed in part keeps its text, and a new item carries the part whose design
changed. An item the sync split is two items: the ticked one has landed, and the open one that
carries a `Split <date> from:` sub-item has not. An item the sync marked `Superseded:` is replaced
or removed by this skill, and the log line records it.

## 4. Rewrite the Pages

Rewrite each page the operation reaches to the current design, and leave no dated note narrating the
old one. Each rewrite holds to the references:

- **Items**: a new or replaced item meets `task-lists.md`, and each phase keeps 3 to 12
- **Decisions**: a recorded decision meets `decisions.md`, and carries no checkbox
- **Issues and order**: the phase table, the sequencing diagram and the roadmap still agree, per
  `issues-and-sequencing.md`
- **Blocks**: a changed block meets `code-blocks.md`
- **Names**: a new or renumbered phase page, and a new research page, are named as `naming.md` sets

Make an amendment that reaches up to five pages in the session. Where it reaches more than five
pages, brief one `design-writer` agent per disjoint set, with the pages by path, the decision, the
operation and the landed items it must leave as they are; the brief names no rule, per
`.rule-library/workflow/subagent-dispatch.md`.

## 5. Write the Log Line

Add one line to the plan's amendment log for the amendment, whatever number of operations it made:

- **Where the log lives**: under `## Amendment Log` on the plan's `index.md`, or the single-file
  plan's page, or in `amendments.md` where the folder plan has one
- **What the line says**: the date, what changed with its decision number, and the pages rewritten

```markdown
<!-- Correct: one dated line names the decision, what changed and the pages. -->

- Mar 12 2027: D4 raised the part size to 25,000 rows; phases/02-part-writer.md, decisions.md.

<!-- Disallowed: the change is narrated on the phase page, and the log says nothing. -->

- [ ] The part writer splits at 25,000 rows. (Mar 12 2027: was 10,000 until D4.)
```

Where the log outgrows its section, move it to `amendments.md` from
`docs-writing-plan/templates/parts/amendments.md`, and link it from the index's `Sections` list.

## 6. Report

Where the plan sits on an open pull request of the developer's, commit the amendment and push it to
that branch first. Name each operation made, each page rewritten, the log line, and each landed item
the amendment left as it was. Where the amendment adds a phase with no issue, offer to file one, and
file none without the developer's word.

## What This Skill Refuses

Each neighboring request belongs to another skill:

| Request                                             | Skill                                                                                                      |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Where the plan stands, what is left or what is next | `docs-plan-status`                                                                                         |
| Ticking an item, a status cell or a Today statement | `docs-syncing-plan`                                                                                        |
| A new plan, or one that supersedes this one         | `docs-writing-plan`                                                                                        |
| A change to a spec, an ADR or a spike               | `docs-writing-spec`, `docs-writing-adr` or `docs-writing-spike`, as a correction or a superseding document |
