<!-- Rule-sync: 534fa8f54ddf -->

# Design Document Edits

A design document changes after it is written only by the edits its kind permits.

## Content

The engineering journal records what was intended at a moment, and a record is never revised to
match a changed reality. Three edits are still permitted once a document is written, and each one
answers a different question:

| Edit            | What it changes                                                                   | Reaches    |
| --------------- | --------------------------------------------------------------------------------- | ---------- |
| Correction      | What was already wrong on the day the document was written, before anyone acted   | Every kind |
| Progress update | What a plan records as done: its boxes, sub-items, status lines and Today lines   | Plans only |
| Amendment       | What a plan intends for work not yet landed, on a decision the developer has made | Plans only |

A correction belongs to the writing rather than to a changed reality, so every kind admits one until
someone has acted on the document. A progress update keeps a plan's record of what shipped beside
the reasoning that planned it: the issues and pull requests carry the state of the work, and the
pages record it as well, so a reader learns what is left without leaving the plan. The rules for
what a tick and a sub-item say are
[Plan Content](./plan-content.md#why-a-pull-request-ticks-the-items-it-completes).

### What Belongs Here

This page sets which edits a design document admits once it is written, the form a plan's amendment
takes, and how an amendment and a sync stay apart.

### What Does Not

Three neighboring subjects have pages of their own:

- **Which zone a document goes in**: [Document Placement](../document-placement.md)
- **What a plan's pages and checklist items carry, and how a tick is written**:
  [Plan Content](./plan-content.md)
- **What a new document is named**: [Design Document Names](./document-names.md)

## Only a Plan Is Amended

A large plan is written before most of its work and governs that work for weeks, so the developer
keeps deciding things about it: a phase is added or split, an item is replaced, a decision is
answered. Those decisions change what the plan intends before the work they govern lands, which is
neither a correction nor a progress update. A plan that could record them only as a correction or a
progress update would either go stale while it still directs work, or gather dated notes beside the
old text until the current design is hard to find. The amendment is the edit made for that case.

A spec, an ADR and a spike have no such life. Each is written, used and left, so a change of intent
after someone has acted on one is a new document that supersedes it, and the old one keeps the
reasoning that was available when it was written. Landed work in a plan is held to the same line: it
is never rewritten, because the reasoning behind work that shipped is the reason for keeping the
record.

## Why an Amendment Rewrites What the Plan Intends

When the only form for a change of intent is a dated note beside the old text, the plan keeps every
version of its design on the page, the same decision is narrated on the index, on the phases index
and in the decisions, and a reader has to replay the notes to learn the current design. An amendment
rewrites the affected pages to the current design instead, so the plan reads as the work it still
directs, and the old wording stays in git, where a reader who needs it can find it.

### The Log Keeps the History

Rewriting in place loses the reason the plan changed, so every amendment adds one dated line to the
plan's amendment log, naming what changed and which pages. A single-file plan and a small folder
plan carry the log as a section of their index, and a folder plan large enough to need it carries
`amendments.md`. The log is the one place a reader looks to learn how the plan moved, which a trail
of inline notes spread across every page never gives.

```markdown
<!-- Correct: the phase page shows the current design, and the log carries the history. -->

## Amendment Log

- <date>: phase 3 reads the queue rather than polling the inbox, per D12 (`phases/03-intake.md`)

<!-- Disallowed: the old item stays, and a dated note beside it narrates the change. -->

- [ ] The intake polls the inbox every minute.
  - (<date>) Changed: the intake reads the queue instead, per D12.
```

### Landed Work, Ticks and Syncs Stay Apart

An amendment reaches only work that has not landed. Landed work is the record of what shipped and
the reasoning behind it, so a ticked item keeps its text, and one that later stopped holding keeps
its tick and gains its `No longer holds:` sub-item. An amendment also never ticks an item, because a
tick needs the evidence a pull request or a sync reads from the code, and an amendment is made on a
decision rather than on code.

A sync is the other direction. It changes what the plan records as done, judged against the code,
and never rewrites an item, because an item a sync could rewrite would no longer be the item the
judge was asked about. The one exception is the split of an item that landed in part, which
[Plan Content](./plan-content.md#a-partial-item-is-split) sets: the remaining item carries the
original text verbatim, so both halves still answer to the item the judge was asked about.

Where a pull request or a sync finds an unlanded item that a decision replaced, it records a
`Superseded:` sub-item, which the sync tooling reads as closing the item. The amendment that follows
on the developer's word rewrites or removes the item, the sub-item goes with it, and the log line
carries the history. The `docs-revising-plan` skill makes an amendment, through a closed list of
operations, and the `docs-syncing-plan` skill makes a sync.
