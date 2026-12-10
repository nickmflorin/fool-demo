<!-- Rule-sync: cf3fa0ab7602 -->

# Zone Separation

This page argues why nothing outside the engineering journal references a design document, why a
reference page carries no plan, and why every diagram under the wiki is embedded in a page.

## Content

The wiki and the engineering journal age in opposite ways. A wiki page is edited whenever the code
changes, so it is true at every commit. A journal entry is dated: it records what was intended or
decided on the day it was written, and no later change keeps it true. A reference from outside the
journal to a document inside it joins a document that moves with the code to one that never does,
and that reference is where the journal's contract leaks into the zone around it.

### What Belongs Here

This page sets what may reference a design document, what a design document may name, how a
reference page marks a part that is not built, and where a diagram file under the wiki is shown.

### What Does Not

Three neighboring subjects have pages of their own:

- **Which zone a document goes in**: [Document Placement](./document-placement.md)
- **How the wiki describes a state other than the present**:
  [Transitional Content](./transitional-content.md)
- **What a plan carries and how it changes**: [Design Documents](./design-documents/index.md)

## Nothing Outside the Journal References a Design Document

A reference from a reference page into a plan sends a reader to a description of what was going to
be built, and the reader cannot tell which of its statements still hold. The plan was finished the
day it was written, so the reader inherits its intent as if it were the system.

The rule therefore covers every file outside `docs/engineering-journal/`, not only the wiki. No
markdown link, image, relative path or path written as text points into the journal, in prose, a
table, a code block or a diagram. A path in text counts, because it is a reference a reader follows
by hand, and it goes stale exactly as a link does.

```text
Correct: the reference page states what the system does, with no pointer to the plan behind it.
  The export writes an order list to one CSV file.

Disallowed: the reference page sends the reader into the journal.
  The export writes an order list to one CSV file; see the export plan for the design.
```

The check reads the tracked files whose extension it lists, outside the journal and outside the
paths that operate on the journal or cannot be edited: `tooling/`, the rule corpus's loading links,
the git hooks, the workflow files, the landed migrations and the config files the check names.
Outside the wiki, some text may still name the journal, never as a link:

- **A rule, a mirror, a card or a skill under the directories the check configures**: the paths it
  governs
- **Any other rule, mirror, card or file under `.claude/`**: the zone or one kind folder in it
- **The root `CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING.md` and `README.md`, and `docs/index.md`**: the
  zone or one kind folder in it

### A Design Document May Name the Files It Changes

A plan records what it meant to change, and a record of a change has to say which files the change
reaches. A design document therefore names the files it changes or creates, wiki pages included, as
a tree or in text. The naming is a dated statement of intent, which is what the journal holds, so it
is never held to the wiki's rule of being true at every commit.

### The Two Wiki Exemptions

Rules and skills about design documents have to say where those documents live, or a writer could
not follow them. Two exemptions admit that much and no more:

| Where                                                    | What a page may carry                                                          |
| -------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `docs/wiki/practices/**` and `docs/wiki/reference/ai/**` | Text naming only the zone or one kind folder in it, such as `plans/`           |
| `docs/wiki/practices/documentation/design-documents/**`  | Journal paths in text, because those pages set the convention the paths follow |

Neither exemption admits a link, since a link is a pointer a reader follows into one document. The
first never admits a path below a kind folder: naming where plans live is a fact about the zone, and
naming one plan is a pointer into it.

```text
Correct: a practices page names the kind folder as text.
  A plan is written under `docs/engineering-journal/plans/`.

Disallowed: a practices page points the reader at one entry in the zone.
  The adoption is recorded in the test-runner upgrade plan, linked from this page.
```

The disallowed half is written in words on this page, because a path or a link into the journal
would be the reference this page rules out.

## A Reference Page Carries No Plan

A reference page describes the system as it is. Plan content on it, such as a phase number, an order
of work or a sentence on what lands after what, is the journal's material written into the wiki, and
it is false the moment the plan changes or finishes.

A reader still benefits from knowing where an unbuilt part slots into what exists, so one form is
admitted: the content describing the part is marked `(planned)` in text, or drawn as planned in a
diagram. The mark says only that the part does not exist yet. It carries no date, phase, order or
reason, because each of those is a fact the plan owns and changes.

```text
Correct: the unbuilt part is marked, and the page describes what exists.
  - **CSV export (planned)**: writes an order list to one file

Disallowed: the page carries the plan's sequencing and points at it.
  - **CSV export**: lands in phase 3, after the storage work; see the export plan
```

## Every Wiki Diagram Is Embedded

A diagram file under the wiki exists to be seen beside the prose that explains it. One that a page
only links is a click away from its explanation, and one that no page names is found by nobody, so
each is a defect. Every `.svg` or `.png` under `docs/wiki/` is embedded with a markdown image in the
page that documents its area.

## Applying the Convention

`yarn docs:zones:check` fails a link, an image or a path into the journal from a file it reads,
outside the exemptions, and a diagram file under `docs/wiki/` that no page embeds. Whether a
reference page carries plan content in words, such as a phase number or an order of work with no
path in it, is a judgment the check cannot make, so the review holds that part.
