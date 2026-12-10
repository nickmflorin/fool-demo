# Wiki

The living, curated developer reference and the one front door for developers. Every page here
describes current state and is maintained when reality changes.

## Sections

1. [practices/](./practices/index.md): The prescriptive conventions code is expected to follow, with
   the reasoning behind each. Every page mirrors into `.claude/rules/` and `.github/instructions/`
   at the same path, offset by one segment
2. [reference/](./reference/index.md): How the monorepo actually works. Descriptive, wiki-only, and
   mirrored nowhere

## Structure

Child modules at this level are `[division]/`: one per voice, prescriptive or descriptive, and the
axis has exactly the two values below. A subject is a directory inside the division whose voice it
speaks in, never a third division here: a page about the test setup is `reference/testing/`, and the
convention for writing tests is `practices/`, so the subject lands twice rather than the tree
growing a topical branch at this level.

Both children re-organize on a subject axis one level down and declare it in their own indexes. The
shift is deliberate: voice decides what a page must be and which trees it mirrors into, and a
subject decides neither.

## Content

A stale wiki page is a defect, not a historical artifact. The staleness rule is what separates the
wiki from a dated record, where a page is finished the moment it is written and superseded rather
than updated. If you would write a _new_ document when the code changes, you want records. If you
would _edit_ this one, you are in the right place.

The one sanctioned exception is a transition still in progress, and it belongs only inside a
transitional region that names its refresh event, a checked expiry and what it collapses to.
[Transitional Content](./practices/documentation/transitional-content.md) is the convention.

The wiki has exactly two divisions, and the line between them is whether the page tells you what to
**do** or explains how something **is**:

| Division       | Voice                         | Mirrors into the rule trees?         |
| -------------- | ----------------------------- | ------------------------------------ |
| **practices/** | Prescriptive: how to write it | **Yes.** Every page, no exceptions.  |
| **reference/** | Descriptive: how it works     | **No.** Nothing under it, by design. |

### The Reader Is a Developer

Every page here is written for exactly one audience: a developer working in this repository, at an
editor, who needs to know how something works or how to write something. No page is written for a
stakeholder skimming for status, an operator following a runbook they do not understand, or a future
auditor. That single-reader assumption is load-bearing: it sets the vocabulary (code terms,
unexplained), the depth (mechanism over summary), and the test for whether a sentence earns its
place (does it change what the developer does or understands).

### Technical Content Only

The wiki holds content that discusses or directly relates to the code, the architecture, or the
technical workings of this repository: how things work, how they are implemented, and how they
should be used or written. Documentation that is not technical in that sense does not belong here,
however current it is and however often it would be edited: a business policy, an accounting
treatment or a process document for a non-engineering audience is not wiki content by its freshness.
"Would be edited when things change" makes a page wiki-shaped; being **about the code** is what
makes it wiki content. Both tests must pass.

### What Belongs Here

The wiki holds any page a developer would edit when the code changes: conventions and explanations
of how systems work.

### What Does Not

Non-engineering material does not belong here, however current it is.

Before you add a page, know that anything under `practices/` acquires two counterparts in the agent
rule trees and must be kept in step with them. Anything under `reference/` is yours alone. Put a
page in the division that matches what it says, not the one that looks less like work: a
prescriptive page filed under `reference/` is a convention agents never learn.

## Quick Navigation

| I want to...                                    | Go to                                                                                                                            |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Understand how dependency versions are managed  | [Practices → Dependencies](./practices/monorepo/dependencies/index.md)                                                           |
| Add or upgrade a shared dependency              | [Single Version Policy](./practices/monorepo/dependencies/single-version-policy.md)                                              |
| Know where formatting config is allowed to live | [Practices → Prettier](./practices/monorepo/guardrails/prettier.md)                                                              |
| Know how to shape an index page                 | [Practices → Index Page Structure](./practices/documentation/index-pages.md)                                                     |
| Know what a new workspace has to declare        | [Practices → Adding a Workspace](./practices/monorepo/adding-a-workspace.md)                                                     |
| Know which shared tsconfig a package extends    | [Reference → Shared TypeScript Configurations](./reference/monorepo/structure/typescript.md)                                     |
| Set up the tsconfig for a new workspace         | [Shared TypeScript Configurations → Adding a new workspace](./reference/monorepo/structure/typescript.md#adding-a-new-workspace) |
| Know what a script is called and what it does   | [Reference → Workspace Scripts](./reference/monorepo/structure/scripts.md)                                                       |

## Contributing

1. Choose the division first: prescriptive goes to `practices/`, descriptive to `reference/`
2. Put it in the topical directory it belongs to (create one if needed)
3. Add it to the parent directory's `index.md`, which follows
   [Index Page Structure](./practices/documentation/index-pages.md)
4. Add a quick-navigation entry here if it answers a common "I want to..." question
5. If it landed under `practices/`, create both mirrored counterparts in the same change
6. Update the [documentation index](../index.md) for new top-level sections
