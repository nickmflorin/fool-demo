<!-- Rule-sync: c5b5eba5608c -->

# Usage Guides

<!-- illustrative-paths: docs/protocols -->

This page sets what a usage guide is, what one may target, what it holds and what never goes in the
usage guides directory.

## Content

Most of the reference tree is organized by system, and a page in it documents its system in full:
every option, every state and every step. A developer who only wants to use a tool reads that page
for the few things they need and skips the rest. A **usage guide** is the page written for that
reader. It targets one development tool, workflow or process, says what the target is, and shows how
a developer works with it, as a cheat sheet that links the full reference for everything else. The
guides sit together in `reference/usage-guides/`.

### What Belongs Here

This page defines the usage guide as a kind of page, sets the test a target has to pass, lists what
a guide carries and what it leaves to other pages, and fixes the shape of the directory.

### What Does Not

Neighboring subjects have pages of their own:

- **Whether a reference page is worth writing at all**: [Reference Value](./reference-value.md)
- **Which zone a document goes in**: [Document Placement](./document-placement.md)
- **How the directory's index is shaped**: [Index Page Structure](./index-pages.md)
- **How a diagram or an example inside a guide is written**: [Diagrams](./diagrams.md) and
  [Code Examples](./code-examples.md)

## One Target, and It Is Development Tooling

A guide targets exactly one thing a developer uses to build this software: one tool, one workflow or
one process. Local verification is a target, and so are the Stop hooks, Claude Code as this
repository configures it, and reviewing a pull request. The single target is what makes a guide
findable. A developer arrives knowing the name of the thing they want to use, and the directory's
index lists one page under that name. A second guide for the same target would split that answer in
two, so new material about a target goes into the guide it already has.

The target is never part of the product. A component, a feature and a package's internals are what
the software is made of, and each already has a home built to describe it. A guide to one of them
would be a second description of something that home already carries, kept true by nobody. The table
below names where each near-miss goes:

| Not a usage guide                                                 | Where it goes                                                |
| ----------------------------------------------------------------- | ------------------------------------------------------------ |
| A component, a hook or a shared UI structure                      | JSDoc on the declaration                                     |
| A product feature, or how a capability behaves                    | The reference module that owns the feature                   |
| How a package is built or structured                              | [reference/workspaces/](../../reference/workspaces/index.md) |
| The full mechanics of a tool or a workflow                        | The reference module that owns the target                    |
| What a developer machine needs to run the stack                   | The reference module that owns the machine setup             |
| Failures listed by symptom                                        | The reference module that owns the failing target            |
| A convention a change has to follow                               | [practices/](../index.md)                                    |
| A procedure a person performs outside development, such as a demo | `docs/protocols/`                                            |
| A plan, a proposal or the record of a decision                    | `docs/engineering-journal/`                                  |

A page with no single target fails the same test from the other side. Troubleshooting is organized
by symptom, a glossary by term and an orientation by the whole codebase. Each gathers many subjects,
so none of them is a usage guide, however useful it is to a developer.

```text
Correct: each page names one development tool, workflow or process.
  docs/wiki/reference/usage-guides/local-verification.md
  docs/wiki/reference/usage-guides/stop-hooks.md

Disallowed: a list of symptoms, a product feature and a component.
  docs/wiki/reference/usage-guides/troubleshooting.md
  docs/wiki/reference/usage-guides/conversation-recaps.md
  docs/wiki/reference/usage-guides/segmented-control.md
```

### How a Guide Differs From Local Development

The local development module is the nearest neighbor, and the two overlap at the edges. That module
answers what has to be true on a developer machine: what is installed, what is running, on which
port, and what breaks when it is absent. A usage guide answers how to work with one thing once the
machine is ready. The question the reader arrives with decides the home: "what do I need running" is
local development, and "how do I use this" is a usage guide.

## A Guide Links, and Never Copies

A guide earns its place by being short, and it stays true by owning almost nothing. Every option
table, list of states and file format a guide touches already belongs to a reference page, and
[Reference Value](./reference-value.md) prices every hand-kept paragraph at one edit per change to
its subject. A guide that copied the table would double that price, and the copy is the one nobody
remembers to update. So a guide carries the cases a developer meets most, and links the page that
owns the full set:

```text
Correct: the guide carries the two cases a developer meets most and links the full set.
  "`--dry-run` prints what the seeder would write, and `--only <table>` seeds one table. The
   seeder's reference page lists every flag."

Disallowed: the guide copies the whole flag table, so every new flag changes two pages.
  "| Flag | Default | What it changes |"   (fourteen rows follow)
```

The same reasoning decides three things a guide never becomes:

- **The only place a detail is written**: detail a guide needs that no reference page holds is
  written in the reference module that owns the target, or on the declaration it describes, as
  Reference Value decides, and the guide links to it. A cheat sheet that is also the specification
  can no longer be kept short.
- **A statement of convention**: a guide is descriptive, like every page under `reference/`. Where a
  rule binds how the target is used, the guide links the page under `practices/` that argues it. A
  guide that says what a change must do is a rule with no mirror, which no agent is held to.
- **A preview**: a guide is read by someone about to act, so it covers only what a developer can use
  today. A `(planned)` line in a cheat sheet is an instruction nobody can follow.

## What a Guide Reads Like

A guide is written from the side of the developer using the target, never from the side of the code
that implements it. It opens by saying what the target is and when a developer reaches for it,
before any command, because a reader who does not yet know what the thing is cannot choose between
its options. It explains a concept only as far as using the target needs. Past that opening, it
shows what the developer types or asks for, the choices they have, what each choice changes and what
comes back.

The common cases come first, and they come as tables, example invocations and diagrams ahead of
prose. A guide is consulted in the middle of other work, so the reader scans for the row or the
command that matches what they are doing.

## Why the Directory Is Flat

Every guide is one page directly in the directory, and the directory holds no child directory. A
guide that outgrows one page is carrying reference detail, so the detail moves to the reference
module that owns the target and the guide keeps a link. Splitting the guide into a directory instead
would rebuild the detailed reference a second time, under a name that promises a cheat sheet.

The file is named for its target, with no `guide` or `usage-guide` in the name, since the directory
already says what kind of page it is. The page's title is the target's name followed by
`Usage Guide`, because a title is read away from its directory, in a search result or as the text of
a link. A new guide joins the `## Sections` list of the directory's index in the same change, so the
list a developer scans is always complete.

```text
Correct: one page per target, named for the target.
  docs/wiki/reference/usage-guides/pull-request-reviews.md

Disallowed: the kind of page repeated in the name, and a guide split into a directory.
  docs/wiki/reference/usage-guides/review-usage-guide.md
  docs/wiki/reference/usage-guides/claude-code/hooks.md
```
