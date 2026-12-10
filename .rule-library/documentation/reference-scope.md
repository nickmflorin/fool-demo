---
description:
  'Net-new documentation in a held reference directory is written only on request; a change there
  nobody asked to document corrects existing pages and adds nothing'
paths:
  - 'docs/wiki/reference/ui/**/*.md'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.placement']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/reference-scope.md -->

# Reference Scope

<!-- illustrative-paths: docs/wiki/reference/features docs/wiki/reference/ui -->

Some directories under `docs/wiki/reference/` are held: write net-new documentation in one only when
the request asks for it. A change that touches what a held directory describes, without being asked
to document it, corrects the existing pages where the change made them false and adds nothing: no
page, no section, no example.

## The Held Directories

| Directory                 | Describes                                                    |
| ------------------------- | ------------------------------------------------------------ |
| `docs/wiki/reference/ui/` | The shared components more than one workspace builds against |

- **`docs/wiki/reference/ui/` is a held directory.** It describes the shared components more than
  one workspace builds against.
- **A directory joins the table by a decision of the repository owner, never as a side effect of a
  change.**
- **A row added here is added to the `paths` in the same edit.** The `paths` this rule attaches on
  are the table's rows, one glob per directory.
- **A directory outside the table, `docs/wiki/reference/features/` included, takes net-new
  documentation without a request, and every page written there still passes
  `docs/wiki/practices/documentation/reference-value.md`'s test of whether it is warranted.**

## What a Change Does Unasked

- **Correct what the diff made false, and only that.**
- **A class list the page quotes that the diff changed, a prop the diff renamed, a file the diff
  moved, a statement about something the diff deleted: each is corrected in place.**
- **Every statement that is still true stands as written, per the correction rule in
  `docs/wiki/practices/workflow/agent-behavior.md`.**
- **A correction is never withheld because the fix adds a line.**

```text
The diff renamed `SessionCard` to `RoomCard` and added the `--color-typing-indicator` token for a
item's typing indicator. The page quotes the card's file.

Correct: the page's reference to the renamed component is corrected and nothing else moves.
  - the session card, defined in `components/cards/SessionCard.tsx`
  + the session card, defined in `components/cards/RoomCard.tsx`

Disallowed: a section explaining the new token arrives beside the correction.
  - the session card, defined in `components/cards/SessionCard.tsx`
  + the session card, defined in `components/cards/RoomCard.tsx`
  + ### The Typing Indicator's Color Token
  +
  + The dot pulses through `--color-typing-indicator`, a token this change added to signal that a
  + item is composing a reply ...
```

## What Waits for a Request

Each of these is written in a held directory only on request:

- **A page for a subject that has none is written only on request.**
- **A section describing a mechanism the change introduced (a token, a step, a variant, a slot) is
  written only on request.**
- **An example, whether in a new block or added to an existing one, is written only on request.**
- **A paragraph restating an obligation the code or its JSDoc already carries is written only on
  request.**

The request names the page or the subject: "document the header's type steps", "add a page for the
pager". A checklist line in an issue's definition of done that reads "documentation updated" is not
that request; the correction pass satisfies it. What the pull request body owes when a change
introduces something worth describing here is `docs/wiki/practices/workflow/pr-descriptions.md`,
which binds on every pull request rather than only where a write lands under this directory. A page
the owner has asked for is written in full, with the examples and sections it needs.

- **The request names the page or the subject.**
- **A checklist line in an issue's definition of done that reads "documentation updated" is not that
  request, and the correction pass satisfies it.**
- **A page the owner has asked for is written in full, with the examples and sections it needs.**

```text
Disallowed: a generic checklist line is read as a request to write prose.
  "Definition of Done says 'Documentation updated', so the layout page gains a section."
```
