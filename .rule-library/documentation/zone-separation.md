---
description:
  'Nothing outside docs/engineering-journal references a design document; a design document may name
  the files it changes or creates; a reference page carries no plan and marks unbuilt content as
  planned, and every diagram under docs/wiki is embedded in the page documenting its area'
paths:
  - 'docs/wiki/**'
  - 'docs/engineering-journal/**'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.placement']
  - type: 'hold'
    'on': 'create'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/zone-separation.md -->

# Zone Separation

`docs/wiki/` and `docs/engineering-journal/` are separate zones, and nothing outside the journal
references a design document.

## Nothing Outside the Journal References It

- **A file outside `docs/engineering-journal/` never references anything under it.**
- **A reference is a markdown link, an image, a relative path or a path written as text**, in prose,
  a table, a code block or a diagram alike.
- **A design document may name the files it changes or creates, wiki pages included, as a tree or in
  text.**
- **`yarn docs:zones:check` reads the tracked files whose extension it lists, outside the journal
  and the paths that operate on it (`tooling/`, the git hooks, the workflow files, the landed
  migrations and the config files it names)**, and fails a link, an image or a path into it outside
  the exemptions below.
- **Outside `docs/wiki/`, a rule, its mirror, a card or a skill under the directories
  `yarn docs:zones:check` configures may name the journal paths it governs in text, never as a
  link.**
- **Any other rule, mirror, card or file under `.claude/`, the root `CLAUDE.md`, `AGENTS.md`,
  `CONTRIBUTING.md` and `README.md`, and `docs/index.md` may name the zone or one kind folder in it
  in text, never as a link.**

Two exemptions apply under `docs/wiki/`, and no other:

| Where                                                    | What a page may carry                                                                                           |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `docs/wiki/practices/**` and `docs/wiki/reference/ai/**` | Text, never a link, naming only the zone `docs/engineering-journal/` or one kind folder in it, such as `plans/` |
| `docs/wiki/practices/documentation/design-documents/**`  | Journal paths in text, never a link, as the convention for those documents                                      |

- **The first exemption exists because a rule or a skill about design documents has to say where
  those documents live.** It never admits a path below a kind folder, such as one plan's folder or
  file.

```text
Correct: a practices page names the kind folder as text.
  A plan is written under `docs/engineering-journal/plans/`.

Disallowed: a practices page links the zone, and names one plan's path.
  [engineering journal](../../../engineering-journal/index.md)
  The adoption is recorded in `docs/engineering-journal/plans/<subject>-<Mon><DD><YYYY>/`.
```

## A Reference Page Carries No Plan

- **A page under `docs/wiki/reference/` never carries plan content, a phase number, an order of work
  or a pointer to a plan.**
- **Content describing a part not yet built is marked `(planned)` in text, or drawn as planned in a
  diagram, and nothing more**: no date, no phase, no order of work and no reason it waits.

```text
Correct: the unbuilt part is marked, and the page describes what exists.
  - **CSV export (planned)**: writes an order list to one file

Disallowed: the page carries the plan's sequencing and points at it.
  - **CSV export**: lands in phase 3, after the storage work; see the export plan
```

## Every Wiki Diagram Is Embedded

- **Every diagram file (an `.svg` or a `.png`) under `docs/wiki/` is embedded with a markdown image
  in the page that documents its area.**
- **A diagram that a page only links, or that no page names, is a defect.**

## Applying the Convention

- **`yarn docs:zones:check` fails a reference to the journal from a file it reads, outside the
  exemptions, and a diagram under `docs/wiki/` that no page embeds.**
- **Whether a reference page carries plan content beyond a link or a path is the review's to
  judge**, since the check reads paths, links and images alone.
