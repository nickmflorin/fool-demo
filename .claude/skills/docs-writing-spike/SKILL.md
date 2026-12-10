---
name: docs-writing-spike
description: >-
  Write a committed spike under docs/engineering-journal/spikes/, or a research page under a plan's
  research/ folder, from the repository's spike template: a dated investigation stating the
  question, what was tried, the evidence verbatim, what the findings change and what is not yet
  established. Use when the developer says "write up the spike", "record what we measured", "add a
  research page to the plan", "write up the findings", or invokes /docs-writing-spike, and to
  correct a spike before anyone has acted on it or supersede one after. It never proposes a design,
  which is docs-writing-spec or a plan, and never records a recommendation no evidence supports.
argument-hint: '<subject> [--plan <plan path>]'
---

# Writing a Spike

A spike records an investigation that answered a question reasoning alone could not: what was tried,
on which date, and what it showed. Its blocks record what happened rather than what is proposed. The
references this skill reads sit in `.claude/skills/docs-writing-design/references/`.

## 1. Settle the Checkout and the Place

Choose the checkout per `.rule-library/workflow/checkout-selection.md`, since nothing is written on
`main`. The question decides where the page goes:

| The question was asked by | The page goes                                                      |
| ------------------------- | ------------------------------------------------------------------ |
| One plan                  | A page under that plan's `research/`, which the plan's index lists |
| Nothing in particular     | An entry in `spikes/`, which `spikes/index.md` lists               |

## 2. Settle the Evidence

Settle with the developer the question, what was tried and when, the evidence, what each finding
changes and what remains open. Every block holds a command that ran and its real output, verbatim
and dated, per `code-blocks.md`. A finding with no evidence behind it is listed under
`## Not Yet Established`, never as a finding.

## 3. Create the Page

An entry in `spikes/` is scaffolded from `templates/spike.md`, named as `naming.md` sets:

```bash
yarn workspace @tooling/agents docs-writing-design:scaffold spike <subject> --title "<title>"
```

Add it to `spikes/index.md`.

A page under a plan's `research/` is copied from `templates/spike.md` to the name `naming.md` sets
for `research/`, with `{{title}}` replaced by the study's title. Where the folder does not exist
yet, copy `docs-writing-plan/templates/parts/research/index.md` beside it, and add the folder to the
plan's index `Sections` list. Adding a research page to an existing plan is also an amendment, so
the plan's amendment log gains its line, per `docs-revising-plan`.

## 4. Brief the Writer and Read the Page

Launch one `design-writer` agent for the page. The brief names the page by path, the question, the
evidence with its dates, and `code-blocks.md` by path, and names no rule, per
`.rule-library/workflow/subagent-dispatch.md`.

Read the page against the brief, and send a defect back to the same agent: each block is a command
that ran with its real output, each finding names its evidence, and no proposed design appears.

## 5. Report

Name the page written, and each plan, spec or decision its findings change.

## Correcting or Superseding a Spike

A spike is never amended. Two edits reach it after it is written, per `lifecycle.md`:

- **A correction**: a statement already wrong the day it was written, fixed in place, only before
  anyone has acted on the spike
- **A new spike**: a later investigation of the same question, written through this skill as a new
  page that links the one it supersedes, with the old entry's row in `spikes/index.md`, or the
  plan's `research/index.md`, recording the supersession

## What This Skill Refuses

Each neighboring request belongs to another skill:

| Request                          | Skill                                                                       |
| -------------------------------- | --------------------------------------------------------------------------- |
| A design the findings lead to    | `docs-writing-spec`, or a plan's design                                     |
| A decision the findings settle   | `docs-writing-adr`, or a plan's `decisions.md` through `docs-revising-plan` |
| Work the findings make necessary | `docs-writing-plan` or `docs-revising-plan`                                 |
