---
description:
  'Every document a change adds or moves sits where the boundary statements put it, and every
  reference addition is worth its maintenance'
paths:
  - 'docs/**/*.md'
  - '**/README.md'
select: {}
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['documentation.placement']
    severity:
      - when: ['docs/**/*.md', '**/README.md']
        min: 'nit'
        max: 'fix'
    grounded-in:
      - 'docs/wiki/practices/documentation/document-placement.md'
      - 'docs/wiki/practices/documentation/reference-value.md'
      - 'docs/wiki/practices/monorepo/adding-a-workspace.md'
      - 'docs/wiki/practices/documentation/workspace-documentation.md'
---

# Documentation Lands Where Its Boundary Statements Put It

`docs/wiki/practices/documentation/document-placement.md` places a document by what makes it go out
of date, then by the boundary statement of the directory that covers it, never by the folder's name.
`docs/wiki/practices/documentation/reference-value.md` decides what earns a place under
`docs/wiki/reference/`. `yarn docs:boundaries:check` verifies that a directory states a boundary,
never that a page obeys it. This lens does.

## What the Lens Covers

Every document the diff **adds or moves** under `docs/`, every `README.md` the diff adds or edits at
a workspace root, and every section the diff adds to an existing page under `docs/wiki/reference/`.
Out of scope: a page edited in place without a new section, a misplacement the diff did not
introduce, and any other `README.md` outside `docs/`.

## Placement, Read Against the Boundary Statements

Walk each covered document through three questions, in order, and raise the first it fails:

1. **Is it in the right zone?** `document-placement.md` decides, by its subject test under "Four of
   the Five Zones Are Engineering Only" and then its aging question under "Placing a Document"; the
   zone table in `docs/index.md` gives each zone's answer.
2. **Is it in the right half of the wiki?** `docs/wiki/practices/` prescribes and argues, and every
   page there other than an index argues a rule-library rule or names the tool that enforces its
   convention. `docs/wiki/reference/` describes how a system works and prescribes nothing. A page
   stating what to do under reference is misplaced, and so is a page describing how a system works
   under practices.
3. **Does the directory's boundary statement admit it?** Read `### What Belongs Here` and
   `### What Does Not` in the `index.md` of the directory it landed in and of each ancestor up to
   the zone. A `What Does Not` row naming the page's subject is a finding, and the finding names the
   destination that row gives.

```text
Correct: the finding cites the boundary statement and names where the page goes.
  "[🟠 fix] `docs/wiki/practices/workflow/index.md` sends how a system currently works to
   `docs/wiki/reference/`, and this page describes the release pipeline rather than prescribing
   anything. It belongs under `docs/wiki/reference/ci/`."

Disallowed: the finding judges the folder's name rather than the statement it carries.
  "[🔵 nit] This doesn't really feel like a workflow page."
```

A new directory is in scope as a whole. `docs:boundaries:check` confirms it has a boundary
statement; the review asks whether it should exist, which is whether a parent's declared axis admits
it or the page belonged inside an existing module.

## A Workspace-Root README Points, Never Restates

The three placement questions do not apply to a workspace-root `README.md`: it sits in no zone, and
`docs/wiki/practices/documentation/workspace-documentation.md` governs it for a project of any kind,
a yarn workspace or not. That page supplies the test: the README carries the project's name, one
sentence and a link to its reference module, and nothing the module holds. A README that carries
setup steps, commands, configuration or description beyond that sentence is the finding, and the
finding names the reference page the content belongs on.

## A Workspace's Modules Sit Under Its Folder Group

A reference, practices or rule module the diff adds for a workspace sits at
`workspaces/<folder-group>/<name>/` in its tree, per the same page. A module added at a flat
`workspaces/<name>/` path is the finding, and the finding names the folder-group path.

## Reference Additions Are Weighed

A page or section the diff adds under `docs/wiki/reference/` is weighed on the six questions in
`reference-value.md`. Cite the question the addition fails and name where its content belongs
instead, which for a single construct is the JSDoc on that declaration; never restate the questions
in the finding. `docs/wiki/practices/documentation/reference-scope.md` decides what may be added
unasked to a held directory.

```text
Correct: the failing question is named, and the destination is concrete.
  "[🔵 nit] This page documents the props and rendering of one component, which has a more specific
   home: the JSDoc on `ConversationTranscript` would carry it and change with it
   (docs/wiki/practices/documentation/reference-value.md, question 6)."

Disallowed: the finding restates the weighing and names no destination.
  "[🔵 nit] Reference pages should be worth their maintenance, and this one isn't."
```

## What Not to Raise

- **A document the diff did not add or move.** A pre-existing misplacement is inventory for its own
  change.
- **What the docs checks validate.** A missing boundary statement (`docs:boundaries:check`), a
  broken link (`docs:links:check`) or an absent axis declaration (`docs:axes:check`) fails CI, and a
  failing check is never a review comment, per `docs/wiki/practices/workflow/code-review.md`.
- **An engineering journal entry that disagrees with the code**, per the same page.

## Rating

Floored at `nit`, capped at `fix`: a misplaced page costs findability and invites a second copy,
never behavior.

| Finding                                                         | Rung                                |
| --------------------------------------------------------------- | ----------------------------------- |
| A page in a zone or a wiki half whose boundary excludes it      | `fix`                               |
| A page a `What Does Not` row sends somewhere else               | `fix`                               |
| A new directory no declared axis admits                         | `fix`                               |
| A workspace-root README that restates its reference module      | `fix`                               |
| A new workspace module at a flat path, not its folder group's   | `fix`                               |
| A reference addition that fails the weighing in reference-value | `nit`, `fix` where it restates code |
