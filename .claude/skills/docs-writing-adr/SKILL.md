---
name: docs-writing-adr
description: >-
  Write a committed architecture decision record under docs/engineering-journal/adr/ from the
  repository's template: one decision already made, with authority beyond one change, stated with
  its context, the decision and its consequences, and its row in the zone's README table. Use when
  the developer says "write an ADR", "record this decision", "make this an architecture decision",
  or invokes /docs-writing-adr, and to correct a record before anyone has acted on it or supersede
  one after. It never weighs options still open, which belong in a plan's decisions page or a spec,
  and never carries implementation detail.
argument-hint: '<subject>'
---

# Writing an ADR

An architecture decision record (ADR) states one decision that later changes in the repository must
honor. The decision is already made when the record is written: options still open belong in a
plan's `decisions.md` or a spec. The references this skill reads sit in
`.claude/skills/docs-writing-design/references/`.

## 1. Settle the Checkout and the Decision

Choose the checkout per `.rule-library/workflow/checkout-selection.md`, since nothing is written on
`main`. Then settle with the developer the context that forces the decision, the decision in one
sentence, and its consequences. Where the decision came from a plan's register, the register's
section links the record once it exists, per `decisions.md`.

## 2. Scaffold the Record

The scaffold creates the page from `templates/adr.md`, named as `naming.md` sets, with no sequence
number:

```bash
yarn workspace @tooling/agents docs-writing-design:scaffold adr <subject> --title "<title>"
```

Add the record's row to the table in `adr/README.md`.

## 3. Brief the Writer and Read the Page

Launch one `design-writer` agent for the page. The brief names the page by path, the context, the
decision and its consequences, and `code-blocks.md` by path, and names no rule, per
`.rule-library/workflow/subagent-dispatch.md`.

Read the page against the brief, and send a defect back to the same agent: the decision reads in the
present tense, carries at most one or two small blocks that state it, and names nothing that would
need updating when the code moves.

## 4. Report

Name the record written and its row in `adr/README.md`.

## Correcting or Superseding an ADR

A record is never amended. Two edits reach it after it is written, per `lifecycle.md`:

- **A correction**: a statement already wrong the day it was written, fixed in place, only before
  anyone has acted on the record
- **A new record**: any later change of the decision, written through this skill as a new entry
  whose `Context` links the record it supersedes, with the `Current status` cell of the old record's
  row in `adr/README.md` naming the new one

## What This Skill Refuses

Each neighboring request belongs to another skill:

| Request                                       | Skill                                                                                  |
| --------------------------------------------- | -------------------------------------------------------------------------------------- |
| A decision still open, with options to weigh  | `docs-writing-plan` or `docs-revising-plan`, in `decisions.md`, or `docs-writing-spec` |
| The design of the change the decision governs | `docs-writing-spec`                                                                    |
| The evidence a decision rests on              | `docs-writing-spike`                                                                   |
