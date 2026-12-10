---
description:
  'A design document is changed after it is written only by a correction, a plan progress update or
  a plan amendment; an amendment rewrites unlanded intent and logs it, landed work is never
  rewritten, and a spec, ADR or spike is superseded rather than amended'
paths:
  - 'docs/engineering-journal/plans/**'
  - 'docs/engineering-journal/specs/**'
  - 'docs/engineering-journal/adr/**'
  - 'docs/engineering-journal/spikes/**'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.placement']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/design-documents/document-edits.md -->

# Design Document Edits

A design document admits three edits once it is written, and no other:

| Edit            | What it changes                                                                                                         | Reaches    |
| --------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------- |
| Correction      | What was already wrong on the day the document was written, before anyone acted on it                                   | Every kind |
| Progress update | What a plan records as done: its boxes, their dated sub-items, its status cells and lines, and its Today statements     | Plans only |
| Amendment       | What a plan intends for work that has not landed (a phase, an item or a decision), on a decision the developer has made | Plans only |

- **The issues and pull requests carry the state of the work, and the plan's pages record it too.**
- **Keep a plan's progress current as work lands**, in the form
  `docs/wiki/practices/documentation/design-documents/plan-content.md` sets for a tick and its
  sub-items.
- **Never rewrite landed work, and never revise any other part of a design document to match what
  happened afterwards.**
- **A spec, an ADR or a spike is never amended.** It is corrected before anyone acts on it, and
  superseded by a new document after that.

## An Amendment Rewrites What the Plan Intends

An amendment records a decision the developer made that changes what a plan intends for work that
has not landed.

- **An amendment changes unlanded intent alone**: it adds, changes, splits, merges, re-sequences or
  drops a phase that has not landed, adds, replaces or removes an unlanded item, records or reverses
  a decision, or adds an optional part.
- **Rewrite the affected pages to show the current design.** A replaced item is rewritten in place,
  and no dated note beside the old text narrates what it used to say.
- **Add one dated line to the plan's amendment log for each amendment**, naming the date, what
  changed and which pages. The log is a `## Amendment Log` section on the index of a single-file or
  small folder plan, or `amendments.md` where a folder plan carries one.

```markdown
<!-- Correct: the phase page shows the current design, and the log carries the history. -->

## Amendment Log

- <date>: phase 3 reads the queue rather than polling the inbox, per D12 (`phases/03-intake.md`)

<!-- Disallowed: the old item stays, and a dated note beside it narrates the change. -->

- [ ] The intake polls the inbox every minute.
  - (<date>) Changed: the intake reads the queue instead, per D12.
```

- **A ticked item keeps its text**, and one that later stopped holding keeps its tick and gains its
  `No longer holds:` sub-item.
- **An amendment never ticks an item.** A tick is a progress update, made by the pull request that
  lands the item or by a sync.
- **A sync changes only what a plan records as done, judged against the code, and never rewrites an
  item apart from splitting one that landed in part**, in the form
  `docs/wiki/practices/documentation/design-documents/plan-content.md` sets.
- **A `Superseded:` sub-item is what a pull request or a sync records against an unlanded item a
  decision replaced**, and the sync tooling reads it as closing the item. The amendment that then
  rewrites or removes the item takes the sub-item with it, and its log line carries the history.
- **The `docs-revising-plan` skill makes an amendment, and the `docs-syncing-plan` skill a sync.**
