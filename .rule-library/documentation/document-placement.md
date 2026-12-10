---
description:
  'The top-level zones under docs/ are a closed set; place a document by the aging test, never by
  adding a folder'
paths:
  - 'docs/**/*.md'
select:
  acts: ['design-document']
enforcement:
  - type: 'tool'
    by: ['docs:boundaries:check', 'docs:axes:check']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.placement']
  - type: 'hold'
    'on': 'create'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/document-placement.md -->

# Document Placement

<!-- illustrative-paths: docs/assets docs/business docs/protocols -->

## The Top-Level Zones Are a Closed Set

Do not add a directory at the root of `docs/`. The zones there are fixed, each states its own
boundary, and `docs/index.md` is the only file at that level.

A new zone is warranted only for an entire **class** of document that no existing zone can hold,
shown by the aging test below and not by the document feeling different from its neighbors. A new
subject is a subdirectory inside an existing zone. Proposing a zone is a decision made with the
repository owner, never a side effect of filing a document, and it costs a boundary statement, an
entry in `docs/index.md` and a rewrite of every cross-link that moves.

## Four of the Five Zones Are Engineering Only

`docs/wiki/`, `docs/engineering-journal/`, `docs/protocols/` and `docs/assets/` hold engineering and
development material and nothing else. A document whose subject is not the building of this software
never goes in one of them, however well it fits the shape of the folder.

`docs/business/` is the only zone for non-engineering material: patents, investor and positioning
material, and finance policy. Do not widen it by analogy.

The test is the **subject**, not the author or the audience. A capture protocol written by an
operations lead is engineering material, because it produces the input to a pipeline in this
repository. A capitalization policy written for engineers is business material, because it governs
the accounting.

## Placing a Document

Answer in this order:

1. **What makes it go out of date?** That picks the zone.
2. **Which subdirectory's boundary statement covers it?** Every directory under `docs/` states what
   belongs in it and where the near-misses go. Read that statement rather than guessing from the
   folder name.
3. **Still nothing fits?** Say so and ask. Do not create a root-level folder to resolve it.

```text
Correct: a new subject inside the zone its aging behavior selects.
  docs/<zone>/<existing-section>/new-page.md

Disallowed: a root-level folder created because no section felt right.
  docs/new-thing/
```

## Where Design Document Templates Live

- **Start a committed design document from the template in the skill that creates its kind**, under
  that skill's `templates/`: `docs-writing-plan` for a plan and each of its optional parts, and
  `docs-writing-spec`, `docs-writing-adr` and `docs-writing-spike` for the other three kinds.
- **The `docs-writing-design` skill routes a request to the skill that owns it and holds no
  template.**
- **Never add a template to a zone under `docs/`**, since a living file is not a dated record.

```text
Correct: the template lives beside the skill that copies it, and the record lands in its zone.
  .claude/skills/docs-writing-spec/templates/spec.md
  docs/engineering-journal/specs/<subject>-<Mon><DD><YYYY>.md

Disallowed: the template sits among the records it produces.
  docs/engineering-journal/specs/template.md
```

## When a Page Becomes a Module

A **module** is a directory holding an `index.md` and the pages it parents. A page becomes one when
it contains more than one thing a reader would look for separately. Length is the prompt and seams
are the permission; neither decides alone. A split is caused by a classification, never by length:
the axis exists first and the pages fall out of it. A split does not shorten anything.

| Page length     | What it means                                                               |
| --------------- | --------------------------------------------------------------------------- |
| Under 225 lines | Stays a page, whatever its heading count                                    |
| 225 to 400      | Split only if the seams are clean and each child is substantial             |
| 400 to 600      | On notice. Split unless it is genuinely one subject, and say so if it stays |
| Over 600        | Split, or record in the page why it resists splitting                       |

The bands are read together with the seam test, never on their own. A 500-line page with one subject
stays; a 250-line page carrying three unrelated subjects should already have been three pages.

**A seam is clean only if the child can stand alone.** Could this section carry its own
`What Belongs Here` and `What Does Not` without repeating its parent's? Two signals corroborate the
test, and neither is sufficient alone:

- **The child is page-sized.** A prospective child well under 100 lines reads as a heading rather
  than a seam. The exception is a module organized on a taxonomy, where a short child is correct
  because its absence would be a hole in the set.
- **The axis can be named without listing the children.**
  `docs/wiki/practices/documentation/index-pages.md` requires a `## Structure` section naming the
  slot rather than enumerating what fills it. If that sentence cannot be written, the split has no
  axis and the pages are an arbitrary partition of one argument.

Pages over the line are listed by a command, never by name:

```bash
# Pages past the on-notice band, longest first.
git ls-files 'docs/wiki/practices/*.md' | xargs wc -l | sort -rn | awk '$1 > 400 && !/total/'
```

What it returns are candidates until each is assessed against the seam test, and the assessment
belongs in its own change rather than riding along with an unrelated edit.

## Every Directory Carries a Boundary Statement

A new subdirectory gets its `index.md` before it gets a second page, and it is added to its parent's
`## Sections` list in the same change. The headings that index carries and the check that holds them
are `docs/wiki/practices/documentation/index-pages.md`.

Reconcile the new directory with the axis its parent's `## Structure` section declares, in the same
change. A directory matching no stated axis means the page belonged inside an existing module or the
parent's declaration is wrong: fix one of the two.

The shape that `index.md` follows is `docs/wiki/practices/documentation/index-pages.md`.
