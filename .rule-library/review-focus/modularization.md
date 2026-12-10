---
description:
  'A pass over every module the diff changes, asking whether each file sits in the layer and the
  feature its kind and subject give it, whether each import keeps features and layers one-way, and
  whether each name, shape and piece of content in a shared module belongs to that module rather
  than to one consumer'
paths:
  - '**/*.<js-ts>'
  - '**/*.sh'
  - '**/package.json'
select:
  anticipates: ['**/*.py', '**/*.rs', '**/*.cpp', '**/*.h']
enforcement:
  - type: 'review'
    'on': ['production']
    reviewers: ['claude']
    classifications:
      - 'architecture.placement'
      - 'architecture.boundaries'
      - 'architecture.dependencies'
    severity:
      - when: ['**/*']
        min: 'blocking'
        max: 'blocking'
    grounded-in:
      - 'docs/wiki/practices/code-quality/code-organization/modularization.md'
      - 'docs/wiki/practices/monorepo/structure/apps/frontend/layout.md'
      - 'docs/wiki/practices/monorepo/structure/ui-workspaces/folders.md'
      - 'docs/wiki/practices/monorepo/structure/ui-workspaces/features.md'
      - 'docs/wiki/practices/monorepo/structure/ui-workspaces/feature-imports.md'
      - 'docs/wiki/practices/code-quality/code-organization/subject-vocabulary.md'
      - 'docs/wiki/practices/ui/components/graduation.md'
      - 'docs/wiki/practices/monorepo/structure/packages/ui/contract.md'
      - 'docs/wiki/practices/monorepo/structure/apps/frontend/parity.md'
---

# Every Module the Diff Changes Is Read for Where It Sits and Whose Words It Uses

A module that sits in the wrong place, or that speaks one consumer's vocabulary, still compiles and
passes its tests. The cost arrives with the next consumer, which has to import across a boundary the
wrong way or describe itself in another app's terms. This lens is the review's sweep of placement,
import direction and subject vocabulary over every module the diff changes, while the change still
has no second consumer to migrate.

## What the Lens Covers

The lens reads every module the diff changes, not only the files it adds or moves:

- Each file the diff adds, moves or renames
- Each import the diff adds that crosses a feature, a layer folder or a workspace
- Each name the diff adds to a module other code imports: a type, a member, a prop, a file or copy
- Each `package.json` the diff adds, for the question of a new workspace

Out of scope:

- Test files, in each language's convention: a `.test` or `.spec` file, a `tests/` or `test/`
  folder, a Go `_test.go` file, a Python `test_` or `_test` file
- Vendored and generated code, such as a third-party SDK's headers or a generated client
- A module the diff edits only inside a body, adding no import, no exported name and no copy

## The Table Is Built Before Any Finding Is Written

One row per covered item, one column per question below, filled before a finding is written. A cell
holds `✓`, `-` where the question does not apply, or the finding in a few words:

```text
| Item                               | Placement | Imports          | Names   | Shapes           | Content     | Package home | Parity | New workspace |
| ---------------------------------- | --------- | ---------------- | ------- | ---------------- | ----------- | ------------ | ------ | ------------- |
| packages/threads/src/message.ts    | ✓         | ✓                | `clerk` | -                | ✓           | ✓            | -      | -             |
| features/refunds/RefundSummary.tsx | ✓         | Orders, and back | ✓       | `isHelpDeskView` | "Help desk" | ✓            | -      | -             |
| lib/format/currency.ts             | ✓         | A feature        | ✓       | -                | -           | ✓            | -      | -             |
| packages/receipts/package.json     | -         | -                | -       | -                | -           | -            | -      | Threads could |
```

The cells holding a finding reach the review. Where every cell is `✓` or `-`, the body's closing
table carries one row, `Modularization ✅`. A sweep whose table was never built is recorded as not
run.

## The Eight Questions

Each question is read against the code and the page it names, never against a file's name alone:

1. **Placement**: is the file in the layer folder its kind is given, per
   `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md` and
   `docs/wiki/practices/monorepo/structure/ui-workspaces/folders.md`, and in the feature whose
   subject it is about, with flat buckets and sub-features one layer deep, per
   `docs/wiki/practices/monorepo/structure/ui-workspaces/features.md`?
2. **Imports**: does an added import make two features import each other, per
   `docs/wiki/practices/monorepo/structure/ui-workspaces/feature-imports.md`, or make a lower layer
   import a higher one, such as a `lib/`, `ui/`, `domain/` or `server/` module importing a feature,
   or a shared package importing an app?
3. **Names**: does a name the diff adds to a shared module belong to a consumer's subject or a
   sibling domain's, per `docs/wiki/practices/code-quality/code-organization/subject-vocabulary.md`?
4. **Shapes**: does a member, a prop, a parameter or a branch exist for one consumer of a module
   several consume?
5. **Content**: is copy, a default, a URL or a constant in a shared module one product's or one
   app's?
6. **Package home**: does code added to a shared package bring a dependency, or knowledge of an app,
   that the package does not need; does app code repeat what a shared package already holds; is code
   that two apps hold alike still in the apps, per `docs/wiki/practices/ui/components/graduation.md`
   and `docs/wiki/practices/monorepo/structure/packages/ui/contract.md`?
7. **Parity**: does a frontend name or place a subject differently from another frontend that
   renders the same subject, per `docs/wiki/practices/monorepo/structure/apps/frontend/parity.md`?
8. **New workspace**: does a workspace the diff adds hold what no existing one could?

```text
Correct: the finding names the consumer that owns the concept, and where the mapping belongs.
  "[🔴 blocking] `MessageSide` in packages/threads/src/message.ts is typed `'clerk' | 'customer'`,
   the roles of the help-desk app, which is the one consumer that has clerks. Name the sides from the
   thread, `'sent' | 'received'`, and map the roles to sides in the help-desk app where it renders
   the thread, so a second app can use the thread without calling its users clerks
   (docs/wiki/practices/code-quality/code-organization/subject-vocabulary.md, The Consumer Maps at
   the Boundary)."

Disallowed: the finding names no consumer, no owner of the concept and no place for the mapping.
  "[🔵 nit] These names feel a bit app-specific; consider making them more generic."
```

## What Not to Raise

- **A module the diff did not touch.** A file already misplaced on `main`, or a name already drawn
  from a consumer, is inventory for its own change.
- **A module's depth, its seams and what it exports.** The deletion test, a sequence callers
  assemble, a seam with one adapter, a dependency created at import time, a wildcard export and an
  exported name without its subject are `.rule-library/review-focus/codebase-design.md`'s. That lens
  weighs a module's shape, and this lens weighs where a module sits and whose words it uses.
- **A name without its subject.** A name is this lens's only where it belongs to a consumer or a
  sibling domain.
- **A `package.json` dependency edge.** Whether an edge should exist, and whether every surface that
  ships the dependent knows of it, is `.rule-library/review-focus/dependency-edges.md`'s. This lens
  raises code placed in a package it does not belong in, which a new edge can follow from, and never
  the edge itself.
- **Test files.** Where a spec goes and what it names is
  `docs/wiki/practices/code-quality/testing/spec-placement.md` and
  `docs/wiki/practices/code-quality/testing/spec-structure.md`.
- **What a checker reports.** A failing check is never a review comment, per
  `docs/wiki/practices/workflow/code-review.md`.

## Rating

Floored and capped at `blocking`: a misplaced module or a consumer's word in a shared one costs
every later consumer that imports across it or maps around it, so it is corrected before the merge,
before a consumer builds on it, although it never ships a defect on its own. A placement that
produces an actual defect, such as server code reaching a browser bundle through an import, is a
correctness finding rated on what it breaks, and this band does not apply to it.

| Finding                                                                     | Rung       |
| --------------------------------------------------------------------------- | ---------- |
| A file outside the layer folder or the feature its kind and subject give it | `blocking` |
| Two features that import each other                                         | `blocking` |
| A lower layer, or a shared package, importing a higher layer or an app      | `blocking` |
| A name in a shared module drawn from a consumer's or a sibling's subject    | `blocking` |
| A member, a prop, a parameter or a branch that exists for one consumer      | `blocking` |
| Copy, a default, a URL or a constant in a shared module that is one app's   | `blocking` |
| Code in a package that does not need it, or app code a package already has  | `blocking` |
| Code two apps hold alike that has not moved to a shared package             | `blocking` |
| A frontend naming or placing a subject differently from another frontend    | `blocking` |
| A new workspace holding what an existing one could                          | `blocking` |
