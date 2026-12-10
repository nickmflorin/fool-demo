# Task Lists in a Plan

A phase's `## Done When` list is the one ticked list in a plan, and the `docs-syncing-plan` skill
judges each item against the code. The requirements are
`.rule-library/documentation/design-documents/plan-content.md`, argued in
`docs/wiki/practices/documentation/design-documents/plan-content.md`, which also sets how an item is
ticked and which dated sub-items it may gain. This page is what a writer checks an item against.

## What One Item Says

An item is written so that a reader holding only the code, a page or the tracker can say whether it
holds. Four requirements shape it:

1. **One result per item**: an item with "and" between two results is two items
2. **The behavior first, then the name that shows it**: a file is named only where the file is the
   deliverable, such as a rule, a skill or a page
3. **What calls or uses it**: an item names its caller, its registration or the job that runs it,
   because built but unwired is not done
4. **Judgeable from evidence**: the code, a page or tracker state settles it, never a belief

```markdown
<!-- Correct: one result each, the behavior leads, and the caller is named. -->

- [ ] An export of more than 10,000 rows is written in parts, and the export job's runner calls the
      part writer.
- [ ] The `exports:prune` script deletes export files older than 30 days, and the nightly workflow
      runs it.

<!-- Disallowed: four results in one item, a file named where a behavior was meant, and nothing
     says what calls the writer. -->

- [ ] `export-writer.mts` holds the part writer, the row limit, the pruning and the file naming, and
      specs cover them.
```

## What Never Takes a Checkbox

A box is for code, a page or a rule the plan builds. Four kinds of line never take one:

- **A decision**: it is a heading in `decisions.md` with its status, per
  [decisions.md](./decisions.md)
- **A check**: running a checker, a suite or a validator is never plan work, per `plan-content`
- **A GitHub action**: filing, closing or linking an issue is a row of `roadmap.md`, and a pull
  request step is never plan work
- **Machine-local work**: cleaning a worktree, a local file or a local setting leaves nothing in the
  repository to judge

```markdown
<!-- Correct: the decision lives in the register, and the phase depends on it by number. -->

## Depends On

This phase depends on [phase 2](./02-request-model.md) and on decision D3.

<!-- Disallowed: a decision, a check and an issue action dressed as items. -->

- [ ] Decide whether xlsx ships in this phase (D3).
- [ ] Run the exporter's typecheck and suite.
- [ ] File the issue for the pruning work.
```

## The Shape of a Phase's List

A phase's list keeps one level and a bounded length:

- **No nested checkboxes**: a group is a bold line or a sub-heading, and the only lines under a box
  are the dated plain-bullet sub-items `plan-content` defines (`Split <date> from:`, `Superseded:`,
  `No longer holds:`)
- **3 to 12 items**: a phase with more is several phases, or is carrying tasks as results
- **No `Verification` or `Finishing` heading**: a phase ends on what it delivers

```markdown
<!-- Correct: one level, and the sync's dated sub-item is a plain bullet. -->

- [x] The part writer splits an export at 10,000 rows. (<date>: landed in #<pull request number>)
- [ ] The export job's runner calls the part writer.
  - Split <date> from: The part writer splits an export at 10,000 rows, and the export job's runner
    calls it.

<!-- Disallowed: a parent box over child boxes, so one result is counted twice. -->

- [ ] **Build the part writer**
  - [ ] The writer splits at 10,000 rows.
  - [ ] The runner calls the writer.
```

## An Item Once Written

An item's text is what the sync keys it by, so who may change it is fixed by
[lifecycle.md](./lifecycle.md): the `docs-revising-plan` skill rewrites an item that has not landed,
and the `docs-syncing-plan` skill only ticks an item, splits one that landed in part, or adds its
dated sub-items. A split writes the landed and remaining parts as items of their own, so each part
is held to the four requirements of [What One Item Says](#what-one-item-says).
