---
description:
  'A usage guide under docs/wiki/reference/usage-guides/ targets one development tool, workflow or
  process, says what it is and how a developer works with it, and links the reference page for every
  detail'
paths:
  - 'docs/wiki/reference/usage-guides/**/*.md'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.placement']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/usage-guides.md -->

# Usage Guides

<!-- illustrative-paths: docs/protocols docs/wiki/reference/features
     docs/wiki/reference/local-development
     docs/wiki/reference/local-development/troubleshooting.md docs/wiki/reference/ui
     docs/wiki/reference/usage-guides -->

A usage guide is a page under `docs/wiki/reference/usage-guides/` that tells a developer how to work
with one development tool, workflow or process in this repository: what it is, and what the
developer does with it.

## What a Usage Guide Targets

- **Every guide targets exactly one thing a developer uses to build this software**: one tool, one
  workflow or one process, such as local verification, the Stop hooks or reviewing a pull request.
- **The target is development tooling or a development process, never a component, a feature, a
  package's internals or the product itself.**
- **A page with no single target is not a usage guide.** Troubleshooting, a glossary, an
  orientation, a first-run sequence, a list of questions and answers and an inventory each gather
  many subjects, and none of them goes in this directory.
- **One target has one guide.** New material about a target that already has a guide goes into that
  guide.
- **A usage guide is created in this directory and nowhere else under `docs/`.**

## What Does Not Belong

Each kind of page below has a home of its own, and none is written in this directory:

| Not a usage guide                                                                     | Where it goes                                                                                                    |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| A component, a hook or a shared UI structure                                          | `docs/wiki/reference/ui/`, or JSDoc on the declaration                                                           |
| A product feature, or how a capability behaves                                        | `docs/wiki/reference/features/`                                                                                  |
| How a package is built or structured                                                  | `docs/wiki/reference/workspaces/`                                                                                |
| The full mechanics of a tool or a workflow: every option, state, file format and step | The reference module that owns the target, such as `docs/wiki/reference/workflows/` or `docs/wiki/reference/ai/` |
| What a developer machine needs to run the stack                                       | `docs/wiki/reference/local-development/`                                                                         |
| Failures listed by symptom                                                            | `docs/wiki/reference/local-development/troubleshooting.md`                                                       |
| A convention a change has to follow                                                   | `docs/wiki/practices/`                                                                                           |
| A procedure a person performs outside development, such as a demo                     | `docs/protocols/`                                                                                                |
| A plan, a proposal or the record of a decision                                        | `docs/engineering-journal/`                                                                                      |

```text
Correct: each page names one development tool, workflow or process.
  docs/wiki/reference/usage-guides/local-verification.md
  docs/wiki/reference/usage-guides/stop-hooks.md

Disallowed: a list of symptoms, a product feature and a component.
  docs/wiki/reference/usage-guides/troubleshooting.md
  docs/wiki/reference/usage-guides/conversation-recaps.md
  docs/wiki/reference/usage-guides/segmented-control.md
```

## What a Guide Holds

- **A guide opens by saying what its target is and when a developer reaches for it**, before any
  command.
- **A guide explains a concept only as far as using the target needs.**
- **A guide is written from the side of the developer using the target**: what they type or ask for,
  the choices they have, what each choice changes and what comes back.
- **A guide puts the common cases first, as tables, example invocations and diagrams, ahead of
  prose.**
- **A guide links the reference page for every detail and never copies it.** An option table, a list
  of states or a file format stays on the reference page that owns it, and the guide carries the
  cases a developer meets most with a link to the full set.
- **Detail a guide needs that no reference page holds is written in the reference module that owns
  the target, or on the declaration it describes**, as
  `docs/wiki/practices/documentation/reference-value.md` decides, and the guide links to it.
- **A guide states no convention.** Where a rule binds how the target is used, the guide links the
  page under `docs/wiki/practices/` that argues it.
- **A guide covers only what a developer can use today**, so it carries no `(planned)` content.

```text
Correct: the guide carries the two cases a developer meets most and links the full set.
  "`--dry-run` prints what the seeder would write, and `--only <table>` seeds one table. The
   seeder's reference page lists every flag."

Disallowed: the guide copies the whole flag table, so every new flag changes two pages.
  "| Flag | Default | What it changes |"   (fourteen rows follow)
```

## The Directory Stays Flat

- **Every guide is one page directly in `docs/wiki/reference/usage-guides/`, and the directory holds
  no child directory.**
- **A guide that outgrows one page is carrying reference detail.** The detail moves to the reference
  module that owns the target, and the guide keeps a link to it.
- **The file is named for its target in hyphen-case, with no `guide` or `usage-guide` in the name.**
- **The page's title is the target's name followed by `Usage Guide`.**
- **A new guide is added to the `## Sections` list of the directory's `index.md` in the same
  change.**

```text
Correct: one page per target, named for the target.
  docs/wiki/reference/usage-guides/pull-request-reviews.md

Disallowed: the kind of page repeated in the name, and a guide split into a directory.
  docs/wiki/reference/usage-guides/review-usage-guide.md
  docs/wiki/reference/usage-guides/claude-code/hooks.md
```
