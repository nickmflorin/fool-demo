<!-- Generated from .rule-library/documentation/design-documents/document-edits.md by `yarn rules:build` — edit the library file, never this one. Rule body: 534fa8f54ddf -->

# Design Document Edits

A design document admits three edits once it is written, and no other:

- **The issues and pull requests carry the state of the work, and the plan's pages record it too.**
- **Keep a plan's progress current as work lands**, in the form `docs/wiki/practices/documentation/design-documents/plan-content.md` sets for a tick and its sub-items.
- **Never rewrite landed work, and never revise any other part of a design document to match what happened afterwards.**
- **A spec, an ADR or a spike is never amended.**

## An Amendment Rewrites What the Plan Intends
- **An amendment changes unlanded intent alone**: it adds, changes, splits, merges, re-sequences or drops a phase that has not landed, adds, replaces or removes an unlanded item, records or reverses a decision, or adds an optional part.
- **Rewrite the affected pages to show the current design.**
- **Add one dated line to the plan's amendment log for each amendment**, naming the date, what changed and which pages.
- **A ticked item keeps its text**, and one that later stopped holding keeps its tick and gains its `No longer holds:` sub-item.
- **An amendment never ticks an item.**
- **A sync changes only what a plan records as done, judged against the code, and never rewrites an item apart from splitting one that landed in part**, in the form `docs/wiki/practices/documentation/design-documents/plan-content.md` sets.
- **A `Superseded:` sub-item is what a pull request or a sync records against an unlanded item a decision replaced**, and the sync tooling reads it as closing the item.
- **The `docs-revising-plan` skill makes an amendment, and the `docs-syncing-plan` skill a sync.**

Full rule: .rule-library/documentation/design-documents/document-edits.md
