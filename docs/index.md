# Documentation Index

Human-readable documentation for the larder monorepo. Setup, workspace commands and per-package
overviews live in the [repository README](../README.md) and the `CLAUDE.md` files alongside the
code, not here.

## Sections

1. [wiki/](./wiki/index.md): the living developer reference and the one front door (current state,
   maintained when reality changes), split into prescriptive `practices/` and descriptive
   `reference/`
2. [engineering-journal/](./engineering-journal/index.md): dated point-in-time artifacts
   (architecture decisions, plans, design specs and exploratory investigations), corrected before
   use and superseded rather than updated

## Structure

Child modules at this level are `[zone]/`, one per way a document ages, and how a document ages is
the only axis that organizes the root of `docs/`. A subject, however large, is a directory _inside_
the zone its aging behavior selects, never a sibling of one: `docs/database/` would be a subject,
and the wiki would hold it. The set is closed, for the reasons under The Zones Are a Closed Set
below, so this is the one index in the repository where the axis admits no new value without the
repository owner.

## Content

Everything under `docs/` sits in exactly one of two zones. The question that places a document is
**what makes it go out of date**:

| Zone                    | Holds                                            | When reality changes                                    |
| ----------------------- | ------------------------------------------------ | ------------------------------------------------------- |
| **Wiki**                | Current state: how things work and how we work   | The page is **edited**. A stale wiki page is a defect.  |
| **Engineering journal** | Dated artifacts: decisions, plans, specs, spikes | The entry is **left alone**; a newer one supersedes it. |

The general test: if you would **edit** the document when the code changes, it is a wiki page. If
you would **write a new one**, it is a journal entry.

The wiki's current-state contract has exactly one exception. A page may describe a transition still
in progress (a location something is leaving, a target it has not reached) only inside a
transitional region that names what refreshes it, a checked condition that ends it, and what it
becomes then. Anything else describing a state other than the present is a defect, and finished
history belongs in the journal. The convention is
[Transitional Content](./wiki/practices/documentation/transitional-content.md).

## Both Zones Are Engineering Only

`wiki/` and `engineering-journal/` hold engineering and development material and nothing else. A
document whose subject is not the building of this software does not belong in either, however well
it seems to fit the shape of the folder: a finance policy is not a wiki page because it churns, and
a board narrative is not a journal entry because it is dated.

### What Belongs Here

Only this file belongs here. The `docs/` root carries the taxonomy and the pointers into each zone;
every document itself lives inside one of the two zones.

### What Does Not

No document other than this file belongs here: every document lives inside one of the two zones,
never at the root.

## The Zones Are a Closed Set

Do not add a directory here. The zones above are fixed, and a new subject is a subdirectory inside
one of them, which is the right answer in nearly every case.

A zone is a claim about a **kind** of document rather than a subject: the zones are distinguished by
how their contents age, and that is a short list because there are only so many ways a document can
relate to time. A new zone is therefore warranted only for an entire class of document no existing
zone can hold, argued on the aging test above and decided deliberately with the repository owner —
never as a side effect of filing something that fit awkwardly.

When nothing fits, say so and ask. An unresolved placement is a small, visible problem; a root-level
folder created to make it go away is a permanent one.
[Practices → Document Placement](./wiki/practices/documentation/document-placement.md) carries the
full argument.

## Common Filing Mistakes

A near-miss gets filed into the wrong zone often enough to state outright. It concerns a document
that does live under `docs/`, but not where it first looks like it belongs:

- A **dated investigation** belongs in the `spikes/` folder of the engineering journal, never the
  wiki, even when its findings are still true. If the finding should govern how work is done, write
  a wiki page stating the practice, with the reasoning carried over rather than pointed at.

## Contributing to Documentation

1. Keep files focused on a single topic
2. Place it by zone first, using the zone table under Content, then by the folder's own boundary
   statement; every folder under `docs/` states what belongs in it and where the near-misses go
3. Every directory carries an `index.md` following
   [Practices → Index Page Structure](./wiki/practices/documentation/index-pages.md); add new pages
   to their parent index and, for top-level additions, to this file
4. A directory holding child modules declares their axis in its `## Structure` section, as a
   placeholder rather than a list of what exists
5. Run `yarn format` so Prettier normalizes the markdown
6. Run the documentation checks, which validate against the repo: `yarn docs:trees:check` for
   structure trees, `yarn docs:paths:check` for `packages/…` and `.claude/…` paths,
   `yarn docs:boundaries:check` for per-directory boundary statements, `yarn docs:axes:check` for
   the axis declarations, `yarn docs:links:check` for relative links and `yarn symlinks:check` for
   every symlink
