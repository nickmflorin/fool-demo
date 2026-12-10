# The Lifecycle of a Design Document

A design document is written once and then changed only by the edits its kind permits. The
requirements are `docs/engineering-journal/index.md`,
`.rule-library/documentation/design-documents/document-edits.md` and
`.rule-library/documentation/design-documents/plan-content.md`, each argued on its wiki page. This
page says which skill makes which edit.

## The Three Permitted Edits

Three edits are permitted after a document is written, and a plan is the only kind that takes all
three:

| Edit            | What it changes                                                                             | Kinds      | Skill                                                                         |
| --------------- | ------------------------------------------------------------------------------------------- | ---------- | ----------------------------------------------------------------------------- |
| Correction      | A statement that was already wrong the day it was written, before anyone acted on it        | Every kind | `docs-revising-plan` for a plan, and the skill that writes the kind otherwise |
| Progress update | What a plan records as done: ticks, splits, dated sub-items, status cells, Today statements | Plans      | `docs-syncing-plan`                                                           |
| Amendment       | What a plan intends for work that has not landed                                            | Plans      | `docs-revising-plan`                                                          |

Anything else, such as rewording a document to match what the code later became, is not permitted.

## An Amendment

An amendment records a decision the developer made that changes what a plan intends: a new or
changed phase, item or decision. Three requirements shape it:

- **The affected pages are rewritten to the current design**, with no dated inline note narrating
  the old design beside the new one
- **Each amendment adds one dated line to the amendment log**: the date, what changed and which
  pages, under `## Amendment Log` on the index of a single-file plan or a small folder plan, or in
  `amendments.md` where a folder plan has one
- **Landed work is never rewritten**: a ticked item keeps its text, and an item that landed and
  later stopped holding keeps its tick and gains its `No longer holds:` sub-item

```markdown
<!-- Correct: the item is rewritten to the current design, and the log keeps the history. -->

- [ ] The part writer splits an export at 25,000 rows, and the export job's runner calls it.

## Amendment Log

- Mar 12 2027: D4 raised the part size from 10,000 to 25,000 rows; phases/02-part-writer.md.

<!-- Disallowed: the old design stays on the page, narrated by a dated note. -->

- [ ] The part writer splits an export at 10,000 rows, and the export job's runner calls it. (Mar 12
      2027: changed to 25,000 by D4; the 10,000 limit is no longer the plan.)
```

## How an Amendment Meets the Sync

The sync changes only what a plan records as done, judged against the code, and never rewrites an
item apart from splitting one that landed in part. Where its judge finds that a later design
replaced an unticked item no amendment rewrote, it adds the dated `Superseded:` sub-item
`plan-content` defines, and the sync's scripts count a superseded item as settled. That sub-item is
a report, not an amendment: the `docs-revising-plan` skill then replaces or removes the item on the
developer's word, and the log line records it.

### A Split Item Meets an Amendment

Where the judge confirms that an item landed in part, the sync splits it in place: the landed part
ticked with its landing note, then the remaining part unticked, whose first sub-item is
`Split <date> from:` with the original text verbatim. The ticked half is landed work, so an
amendment never rewrites it. The unticked half is unlanded intent, so an amendment may rewrite or
remove it like any other open item, and the `Split` sub-item goes with it. An item that still
carries an older `Partly landed` sub-item is split by the next sync that applies a partial to it.

## A Spec, an ADR or a Spike

A spec, an ADR and a spike are never amended. Before anyone has acted on one, it is corrected in
place. After that, a change of design is a new document that links the one it supersedes, and the
zone's list records the supersession:

- **A spec**: a new spec through `docs-writing-spec`, and the row in `specs/index.md`
- **An ADR**: a new record through `docs-writing-adr`, and the `Current status` cell of the old
  record's row in `adr/README.md`
- **A spike**: a new spike through `docs-writing-spike`, and the row in `spikes/index.md`
