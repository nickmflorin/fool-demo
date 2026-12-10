# Design Documents

This module holds the conventions for the design documents under `docs/engineering-journal/`: what a
plan, a specification or a decision record carries, and what it leaves to the rest of the
repository.

## Sections

1. [Design Document Code Blocks](./code-blocks.md): A code block in a design document states a
   contract, names the code it proposes and has one home
2. [Design Document Edits](./document-edits.md): A design document changes after it is written only
   by a correction, a plan progress update or a plan amendment, which rewrites unlanded intent and
   logs it, and a spec, ADR or spike is superseded rather than amended
3. [Design Document Names](./document-names.md): A new entry in a journal zone is named for its
   subject and dated `<Mon><DD><YYYY>`, with fixed forms for the pages inside a plan folder and a
   closed list exempting the names that predate the convention
4. [Plan Content](./plan-content.md): A plan carries the core implementation alone, with no
   verification checks or pull request steps, states one result per checklist item, and ticks the
   Done When items a pull request completes

## Content

A design document is dated: a spec, an ADR and a spike are superseded rather than updated, and a
plan changes only through the progress updates and amendments
[Design Document Edits](./document-edits.md) sets. The conventions here therefore decide its name
and what belongs on its pages at the time it is written. The shape of a page, the sentences on it
and its diagrams are the neighboring documentation conventions, and they bind a design document as
they bind any other page.

### What Belongs Here

This module sets what a design document is named, what work it describes and what work it leaves
out.

### What Does Not

Three neighboring subjects have pages of their own:

- **Where a design document sits among the documentation zones**:
  [Document Placement](../document-placement.md)
- **The shape of a page and its sections**: [Section Structure](../section-structure.md)
- **The diagrams and the examples on any page**: [Diagrams](../diagrams.md) and
  [Code Examples](../code-examples.md)
