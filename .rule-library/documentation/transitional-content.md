---
description:
  'The wiki, the rule library and every CLAUDE.md describe the present; content about any other
  state is written only inside a transitional region naming a registered expiry, apart from the
  planned mark on a reference page'
paths:
  - 'docs/wiki/**/*.md'
  - '.rule-library/**/*.md'
  - '**/CLAUDE.md'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.truth']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/transitional-content.md -->

# Transitional Content

<!-- illustrative-paths: docs/protocols -->

Every page under `docs/wiki/`, every rule under `.rule-library/` with its generated mirror, and
every `CLAUDE.md` describes the repository as it stands at the commit that contains it. A sentence,
table, tree or example that presents any other state as fact is a defect.

There are **two exceptions in text: a transitional region, and a `(planned)` mark on a page under
`docs/wiki/reference/` carrying no date, phase or order.** No other form admits non-current content
into these trees: not a caveat, a footnote, a "for now", a comment, or a page that calls itself
temporary. The `(planned)` mark names a part not yet built, as
`docs/wiki/practices/documentation/zone-separation.md` sets out. A generated diagram's marked
placeholder for a part that does not exist is the one thing a drawing may show, as
`docs/wiki/practices/documentation/diagrams.md` sets out.

## What Counts as Non-Current Content

Content is non-current when it states, as fact, a state the repository is not in at this commit:

- **A former state is non-current**: where something used to live, what it used to be called or what
  it replaced, in words such as "was renamed from", "moved out of" and "previously".
- **A target not yet reached is non-current**: where something is headed or what it will be once
  work lands, in words such as "headed for", "once the migration completes" and "will move to".
- **A mapping between the two is non-current**: a table or tree pairing current values with target
  values, or a status saying how far something is from its target.
- **A count or list of what is still pending, stated as a property of the repository, is
  non-current.**
- **A real path, name or value cited as an example of a state that will change is non-current**,
  such as a workspace in a legacy location used to illustrate the rule it breaks.

## What Is Never Written, Even in a Region

A region describes a transition **in progress**. Three things are never admitted, inside a region or
outside one:

- **Never write finished history.** A completed change belongs in its commit message, its pull
  request and the engineering journal. A region whose transition has finished has expired, and it
  collapses.
- **Never write a plan.** Intended work with no transition underway is a journal entry under
  `docs/engineering-journal/plans/`, and a page under `docs/wiki/` never links or names that entry,
  per `docs/wiki/practices/documentation/zone-separation.md`.
- **Never write tooling that does not exist yet.** A rule citing a check that has not landed uses a
  `forward-ref` marker, per `docs/wiki/practices/documentation/forward-references.md`, which is not
  an exception to this rule: it states the present ("nothing enforces this today").

## The Region

- **A region fences the smallest block that carries the transitional content, which is a table, a
  tree, a passage, or a section when the whole section is transitional.**

```markdown
<!-- transitional: workspace-migration
     refresh: a workspace named in this region moves or is renamed
     expires: every yarn workspace sits at its target path under its target name
     then: replace the excerpt with the final layout and delete this section's status prose -->

> **Transitional.** This describes the folder-group migration in progress, and is updated as each
> workspace moves.

...the transitional content...

<!-- /transitional -->
```

Every part is required:

1. **The opening marker names a registered condition, never one that has no check, and the check is
   added in the same change as the first region that needs it.** `workspace-migration` must be a key
   of `TransitionalConditions` in
   `tooling/docs/src/wiki/validation/transitional-regions/conditions.mts`, which carries the check
   that decides the condition has arrived.
2. **`refresh:` names the event that makes the region's content wrong while the transition
   continues, and the region is edited in the same change as that event.**
3. **`expires:` states, in words, the condition under which the transition is finished.**
4. **`then:` states exactly what the region becomes once it expires.** That is the content it
   collapses to, the columns or sentences it drops. "Remove the region" alone is not an action when
   current-state content has to replace it.
5. **The visible notice is the first content inside the region.** It is `> **Transitional.**`
   followed by one sentence, so a reader who never sees the comment still knows the block is
   temporary.
6. **The region ends with the closing marker `<!-- /transitional -->`, and is never nested inside
   another.**

- **Everything outside the region states the present.** A sentence outside that repeats "headed for"
  is a defect even when a region above it says the same thing.

## A Region May Cite the Tree

`docs/wiki/practices/documentation/code-examples.md` states the exception that lets a region name a
real path, name or value that is part of its transition.

## Expiry Is a Failing Check

`yarn docs:transitional:check` runs in CI's `static` job, over `docs/wiki/`, the rule library, its
generated mirror and every tracked `CLAUDE.md`. It fails on:

- a marker missing a field, a region missing its notice, a nested region, an unclosed region, and a
  closing marker with nothing open
- a region naming a condition `tooling/docs/src/wiki/validation/transitional-regions/conditions.mts`
  does not define
- a region whose condition has arrived, reporting its `then:` action

A marker inside a fenced code block is an example of the format, and the check does not read it.

- **The change that completes a transition carries out every region's `then:` action, or it does not
  pass.**
- **Content generated into a page carries its region from the generator, and collapses by changing
  the generator.**

Refresh is checked in one case: `yarn docs:paths:check` fails a `packages/…` or `docs/…` path that
no longer exists.

- **Every other refresh is the author's, made in the change that triggers it.**

## Where the Exception Does Not Reach

`docs/engineering-journal/` and `docs/protocols/` are dated and versioned by design, and describe
the moment they were written; they carry no regions. A code comment is held to
`docs/wiki/practices/code-quality/style/commenting/comments.md` and a JSDoc block to
`docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md`, which both ban content that
goes stale without a code change, and neither has a transitional form.

- **`docs/engineering-journal/` and `docs/protocols/` carry no regions.**
- **A code comment and a JSDoc block carry no transitional form.**
