---
description:
  'A new design document entry is named <subject>-<Mon><DD><YYYY>, a plan folder names its phase and
  research pages by a fixed form, and the nonconforming names a closed list grandfathers stay exempt'
paths:
  - 'docs/engineering-journal/plans/**'
  - 'docs/engineering-journal/specs/**'
  - 'docs/engineering-journal/adr/**'
  - 'docs/engineering-journal/spikes/**'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.placement', 'simplicity.naming']
  - type: 'hold'
    'on': 'create'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/design-documents/document-names.md -->

# Design Document Names

Name every new entry directly in `plans/`, `specs/`, `adr/` or `spikes/` under
`docs/engineering-journal/` for its subject, followed by the date it was written:

```text
<subject>-<Mon><DD><YYYY>       a folder entry
<subject>-<Mon><DD><YYYY>.md    a file entry
```

## The Entry Name

- **The name before its extension matches this pattern**, case-sensitively:

  ```text
  ^[a-z0-9]+(-[a-z0-9]+)*-(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)(0[1-9]|[12][0-9]|3[01])20[0-9]{2}$
  ```

- **The date is a real calendar date.** The month is one of the twelve abbreviations, capitalized
  exactly as the pattern writes it, the day is two digits and the year four.
- **The subject starts with a letter, never with a timestamp or a date**, so entries sort by
  subject.
- **The subject never ends in `-design`, `-plan` or `-spec`**, since the zone already names the
  kind.
- **A name is unique within its zone, ignoring case.**
- **A plan and its spec link to each other**, and nothing relies on their names matching.
- **An architecture decision record carries no number.**
- **A backlog `.yaml` file in `plans/` that is a design document is an entry**, and takes the same
  name with its own extension.

```text
Correct: the subject leads, and the date the document was written follows it.
  docs/engineering-journal/plans/order-export-Oct102026/
  docs/engineering-journal/specs/order-export-Oct102026.md

Disallowed: a timestamp leads one name, and the other closes on a kind suffix and a lowercase month.
  docs/engineering-journal/plans/1791000000-order-export-plan.md
  docs/engineering-journal/specs/order-export-design-oct102026.md
```

## Names Inside a Plan Folder

- **A phase page under `phases/` is `NN-<slug>.md` or `NN-M-<slug>.md`, with a two-digit `NN`.**
- **A page under `research/` carries the date suffix an entry carries.**
- **Every other part keeps its fixed name**, such as `decisions.md`, `roadmap.md` or
  `amendments.md`, with no date and no leading digits.
- **`index.md` and `README.md` are exempt everywhere, and so is everything under `imports/`.**
- **A file added inside a grandfathered folder takes these in-folder names.**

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

- **A nonconforming path on the closed list of grandfathered names, declared as data under
  `tooling/monorepo/src/config/`, is exempt.** The list is never computed at run time.
- **A nonconforming path the list does not name is a finding.**
- **A listed path that no longer exists is a finding**, so the list only shrinks.
- **A grandfathered entry keeps its name until a rename of its own takes it off the list**, and is
  never renamed as a side effect of other work.

## Enforcement

- **`yarn docs:journal:check` reports every mechanical finding above, and runs in CI.** A plan and
  its spec linking to each other is left to review.
- **The `design-document-rules` hook denies a write that creates a misnamed entry.**
- **The scaffold of the `docs-writing-design` skill produces conforming names**, dated from the
  clock it is given.
