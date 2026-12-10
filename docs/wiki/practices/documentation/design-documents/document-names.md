<!-- Rule-sync: 7c0bce687832 -->

# Design Document Names

A design document's name leads with its subject and closes on the date it was written.

## Content

A journal zone is read as a listing: a developer opens `plans/` or `specs/` and looks for the
document about a subject. A name that opens on a timestamp sorts the zone by when each document was
written, which nobody searches by, and hides the subject behind ten digits a reader cannot decode at
a glance. A name that opens on the subject puts every document about it side by side, and the date
after it still tells the documents on one subject apart.

### What Belongs Here

This page sets the name a new entry in a journal zone takes, the names inside a plan folder, how the
names that predate the convention stay exempt, and what checks them.

### What Does Not

Two neighboring subjects have pages of their own:

- **Which zone a document goes in**: [Document Placement](../document-placement.md)
- **What a plan's pages carry**: [Plan Content](./plan-content.md)

## The Subject Leads, and the Date Follows

Every new entry directly in `plans/`, `specs/`, `adr/` or `spikes/` is its subject in lowercase
hyphen-case, then the month, the day and the year it was written, as in `order-export-Oct102026`. A
folder entry takes the bare name, and a file entry adds `.md`.

```text
Correct: the subject leads, and the date the document was written follows it.
  docs/engineering-journal/plans/order-export-Oct102026/
  docs/engineering-journal/specs/order-export-Oct102026.md

Disallowed: a timestamp leads one name, and the other closes on a kind suffix and a lowercase month.
  docs/engineering-journal/plans/1791000000-order-export-plan.md
  docs/engineering-journal/specs/order-export-design-oct102026.md
```

The date is written as a month abbreviation, a two-digit day and a four-digit year, so it is a fixed
nine characters a reader parses without a calendar. A one-digit day would make `Oct12026` mean
either the first or the twelfth, so the day is always padded. Two documents on one subject then sort
side by side, and within a subject they do not sort by time (`Apr` sorts before `Jan`), which costs
little because the zone's index and git both give the order in time.

### The Month Is Matched Exactly

The month is capitalized, and the check matches it case-sensitively. A disk that ignores case, as
macOS does by default, treats `-Oct102026` and `-oct102026` as one file, while git and the Linux CI
runners treat them as two paths, so a link typed in the wrong case opens locally and breaks on
GitHub. An exact match on the month catches the misspelled name, and uniqueness ignoring case
catches two entries that one disk would merge.

### The Zone Names the Kind

A subject never ends in `-design`, `-plan` or `-spec`, because the zone the document sits in already
says which kind it is, and the suffix only lengthens every name in the zone. A suffix that is part
of the subject, such as `-backlog`, stays.

### A Plan and Its Spec Link to Each Other

A shared name prefix is a pairing nothing checks: two names drift apart in their prefixes and in
their subjects, and a reader cannot tell a drifted pair from two unrelated documents. The pairing is
therefore a link, from the plan to its spec and back, which a reader follows and a link check can
verify, and nothing relies on the two names matching. An architecture decision record carries no
number for the same reason: the zone's index keeps the order and the status, and a number would be a
second ordering to keep in step.

## Names Inside a Plan Folder

A plan folder holds pages a reader finds by role rather than by date, so only two kinds of page
inside it carry anything beyond a plain name:

1. **Phase pages**: `NN-<slug>.md` or `NN-M-<slug>.md` under `phases/`, with a two-digit `NN`, so
   the listing sorts in the order the phases run and a tenth phase does not sort before the second
2. **Research pages**: the same date suffix an entry takes, under `research/`, because research is
   dated evidence of what was true when it ran

Every other part keeps its fixed name, such as `decisions.md`, `roadmap.md` or `amendments.md`, with
no date and no leading digits, because a reader opens it by what it is. `index.md` and `README.md`
are exempt everywhere, and so is everything under `imports/`, whose names belong to the repository
each journal came from.

```text
Correct: the phases carry their two-digit order, and the research page its date.
  docs/engineering-journal/plans/order-export-Oct102026/
  ├── index.md
  ├── decisions.md
  ├── phases/
  │   ├── index.md
  │   ├── 01-reader.md
  │   └── 02-1-writer.md
  └── research/
      └── row-limits-Oct122026.md

Disallowed: an unpadded phase, an undated research page and a dated fixed part.
  docs/engineering-journal/plans/order-export-Oct102026/
  ├── decisions-Oct102026.md
  ├── phases/
  │   └── 1-reader.md
  └── research/
      └── row-limits.md
```

## Names That Predate the Convention

An entry named before the convention is a dated record that other documents, issues and pull
requests link to by path. Renaming every such entry would break the links the repository cannot see,
so the convention governs new entries and the existing names stay. A new file added inside a
grandfathered folder still takes the in-folder names, because the folder's own name is what is
grandfathered.

The existing names are held on a closed list, declared as data under `tooling/monorepo/src/config/`
rather than computed when the check runs. A computed exemption would exempt whatever is on disk,
including an entry a later branch adds under the old form, while a closed list exempts only the
names it records. The check fails a nonconforming path the list does not name, and also a listed
path that no longer exists, so the list only shrinks: an entry renamed by work of its own comes off
the list in that work, and nothing renames one as a side effect.

## What Checks a Name

`yarn docs:journal:check` reports every name that breaks the pattern, a month in any other case, two
entries equal ignoring case, a misnamed phase or research page, and the stale or missing entries of
the grandfathered list, and the CI docs job runs it. The `design-document-rules` hook denies a write
that creates a misnamed entry, so the finding arrives before the file exists, and the scaffold of
the `docs-writing-design` skill produces a conforming name from the date it is given. Whether a plan
and its spec link to each other is left to review.
