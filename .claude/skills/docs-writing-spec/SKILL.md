---
name: docs-writing-spec
description: >-
  Write a committed spec under docs/engineering-journal/specs/ from the repository's template: the
  design of one change, with its intent, goals and anti-goals, constraints, the approaches weighed,
  the contract and what is left to the builder, with the design-writer agent writing the page from
  the decisions the session settles. Use when the developer says "write a spec", "start a spec",
  "spec this out", "write the design for", or invokes /docs-writing-spec, and to correct a spec
  before anyone has acted on it or supersede one after. It never sequences work into phases, which
  is docs-writing-plan, and never records a decision with lasting authority, which is
  docs-writing-adr.
argument-hint: '<subject> [--issue <number>] [--plan <plan path>]'
---

# Writing a Spec

A spec is the design of one change: what it is for, what it must and must not do, the approaches
weighed and the contract the builder implements. It carries no phases and no task list. The
references this skill reads sit in `.claude/skills/docs-writing-design/references/`.

## 1. Settle the Checkout and the Design

Choose the checkout per `.rule-library/workflow/checkout-selection.md`, since nothing is written on
`main`. Then settle with the developer what the template asks for, and write no page until it is
settled:

- **The intent**: who needs the change and what they cannot do without it
- **The goals, non-goals and anti-goals**: what it delivers, what it leaves out, and what would make
  it fail even if it works
- **The constraints**: each fact that limits the design, with where it is stated
- **The approaches**: each one weighed, with why it is chosen or declined, per `decisions.md`
- **The contract**: the types, schemas, error shapes and state tables, per `code-blocks.md`
- **The plan**: the plan that carries the design out, where one exists or is planned

## 2. Scaffold the Spec

The scaffold creates the page from `templates/spec.md`, named as `naming.md` sets:

```bash
yarn workspace @tooling/agents docs-writing-design:scaffold spec <subject> --title "<title>" --issue <number>
```

Add the spec to `specs/index.md`. Where a plan carries the design out, the spec links the plan and
the plan's index links the spec; nothing pairs them by name.

## 3. Brief the Writer and Read the Page

Launch one `design-writer` agent for the page. The brief names the page by path, the settled design,
each constraint with its source, and `code-blocks.md` by path, and names no rule, per
`.rule-library/workflow/subagent-dispatch.md`.

Read the page against the brief, and send a defect back to the same agent: every approach reads as
it was settled, each block states a contract and no body, and no placeholder comment remains.

## 4. Report

Name the page written, its link to a plan, and every point the design leaves to the builder.

## Correcting or Superseding a Spec

A spec is never amended. Two edits reach it after it is written, per `lifecycle.md`:

- **A correction**: a statement already wrong the day it was written, fixed in place, only before
  anyone has acted on the spec
- **A new spec**: any later change of design, written through this skill as a new entry that links
  the one it supersedes, with the old entry's row in `specs/index.md` recording the supersession

## What This Skill Refuses

Each neighboring request belongs to another skill:

| Request                                        | Skill                |
| ---------------------------------------------- | -------------------- |
| Work in ordered steps, with phases and tasks   | `docs-writing-plan`  |
| One decision with authority beyond one change  | `docs-writing-adr`   |
| A question only measuring or trying can answer | `docs-writing-spike` |
