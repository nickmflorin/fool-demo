# Decisions in a Design Document

A decision is a design call the work turns on. In a plan, every decision sits in one register,
`decisions.md`, from the `docs-writing-plan` skill's `templates/parts/decisions.md`. A spec weighs
its calls under `## Approaches Considered`, and an ADR is one decision already made.

## The Form of a Decision

Each decision in the register is a section of its own, and four requirements shape it:

1. **A `D` number**, assigned in order and never reused, so that a phase, a roadmap row or another
   decision can name it
2. **A status in the heading**: `(Open)`, or `(Decided <Mon> <DD> <YYYY>)` once the developer
   answers, so the heading alone says where it stands
3. **Options with their effects, and one recommendation**: an open decision lists each option with
   what it changes, gains and costs, and marks exactly one `(Recommended)`, listed first
4. **No checkbox**: a decision is never a task-list item, in the register or on a phase page

```markdown
<!-- Correct: the status is in the heading, and the decision carries no box. -->

## D3. Whether Xlsx Ships With the First Export (Decided Mar 08 2027)

The first export writes csv alone, and xlsx follows in phase 3.

<!-- Disallowed: the decision is a ticked box, so its state lives in two places and drifts. -->

- [x] **D3. Xlsx in the first export**: answered, csv alone.
```

A plan keeps one register. A second page for open decisions, a `questions.md` page and a
`## Open Questions` section of another page are not used in a new plan.

## What a Decision Does to the Rest of the Plan

A phase that waits on a decision names it in its `## Depends On` section, and a roadmap row names it
in its `Depends on` cell. A phase that proceeds before the answer records the recommendation as its
provisional default.

Recording or reversing a decision after the plan is written is an amendment, which the
`docs-revising-plan` skill makes, per [lifecycle.md](./lifecycle.md). The decision's section is
rewritten to its current state, and the plan's amendment log gains the line that keeps the history.

## A Decision That Outlives the Plan

A decision whose authority reaches past the one change, such as a constraint every later change in
the repository must honor, becomes an ADR through the `docs-writing-adr` skill. The register's
section then states the decision in one sentence and links the ADR, which is its home from then on.
