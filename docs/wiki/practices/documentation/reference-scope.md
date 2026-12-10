<!-- Rule-sync: 36774152bad1 -->

# Reference Scope

<!-- illustrative-paths: docs/wiki/reference/features -->

This page sets which reference directories are held, when a page in one may gain new material, and
why an unasked change there corrects and never adds.

## Content

Parts of the reference tree describe things every consuming surface builds against, and each page in
them is kept in step with the code for as long as both exist. That makes every paragraph a standing
obligation, and the question this rule settles is who takes one on. The answer is the owner, on
request, and never a change that happened to touch the thing the page describes. A directory where
that answer is enforced is **held**: net-new documentation is written in it only when a request asks
for it.

### What Belongs Here

This page lists the held directories, draws the line between correcting a page in one and adding to
it, and sets what a change may do to one without being asked and what a request to document looks
like.

### What Does Not

Three neighboring subjects have pages of their own:

- **Where a new page goes once it has been asked for**:
  [Document Placement](./document-placement.md)
- **How the page is shaped**: [Index Page Structure](./index-pages.md) and
  [Prose Style](./prose-style.md)
- **How a code example inside the page is written**: [Code Examples](./code-examples.md)

## The Held Directories

Each held directory is listed with what it describes:

| Directory       | Describes                                                    |
| --------------- | ------------------------------------------------------------ |
| `reference/ui/` | The shared components more than one workspace builds against |

The table is short by design. Holding a directory costs every change that touches its subject a
sentence in the pull request body saying what was left undocumented, and that cost is worth paying
only where a change to the subject keeps inviting an unasked paragraph. The shared components are
that case: every consumer builds against them, so every change to one is a temptation to describe
it, and the pages describing them are the ones most read by people who did not write the code.

A directory joins the table by a decision of the repository owner, never as a side effect of a
change. The rule attaches on write under exactly the directories listed, so adding a row means
adding its glob to the rule's `paths` in the same edit.

Outside the table no request is needed, and nothing else is relaxed. A page under
`docs/wiki/reference/features/`, which follows one capability across every package it touches, still
has to earn its place by the test [Reference Value](./reference-value.md) sets: what it buys a
reader against what keeping it true costs. The hold decides whether a page needs asking for; that
test decides whether it should exist at all, and it applies everywhere under `docs/wiki/reference/`.

## Correct, Never Add

A change that touches what a held directory describes, without being asked to document it, does one
thing to the pages there: it corrects what the diff made false. A class list the page quotes that
the diff changed, a prop the diff renamed, a file the diff moved, a statement about something the
diff deleted: each is corrected in place, and every statement that is still true stands as written.
That is the correction pass `docs/wiki/practices/workflow/agent-behavior.md` already describes,
applied to these directories.

```text
Correct: the diff renamed a component the page cites and added a token for an item's typing
indicator, so the page's reference to the component is corrected and nothing else moves.
  - the session card, defined in `components/cards/SessionCard.tsx`
  + the session card, defined in `components/cards/RoomCard.tsx`

Disallowed: the same diff, and a section explaining the new token arrives beside the correction.
  - the session card, defined in `components/cards/SessionCard.tsx`
  + the session card, defined in `components/cards/RoomCard.tsx`
  + ### The Typing Indicator's Color Token
  +
  + The dot pulses through `--color-typing-indicator`, a token this change added to signal that a
  + item is composing a reply ...
```

The disallowed form is the natural one, which is why it needs a rule. The author has just built the
mechanism, understands it completely, and the page describing the component is open in the next tab.
Writing the section costs five minutes and feels like diligence.

## Why a Section Written Alongside Its Subject Is the Wrong Section

Three things are wrong with a section written alongside the change that introduced its subject, and
none of them is the prose:

1. **It is written from the implementer's vantage.** The section explains the mechanism the way the
   person who built it thinks about it (the token, the merge registration, the reason the value was
   not rounded), where a reader of a reference page wants to know what the thing does and what it
   takes. The two accounts overlap and are not the same, and the first is already in the JSDoc and
   the pull request body.
2. **It is written before the shape has settled.** A mechanism introduced this week is the most
   likely thing in the tree to change next week, and the section describing it is then either
   corrected again or left describing something that no longer exists. The owner's request comes
   once the shape has held long enough to be worth describing.
3. **It is reviewed inside a diff about something else.** A pull request that renames two values and
   adds fourteen lines of reference prose is reviewed as a rename, and the prose rides through on
   the approval the code earned. Documentation added on request arrives in a change whose subject it
   is, and is read as such.

## What a Request Looks Like

A request names the page or the subject: "document the header's type steps", "add a page for the
pager", "the layout page should explain the gutter". A checklist line in an issue's definition of
done that reads "documentation updated" is not that request. It is a reminder that the correction
pass is owed, and it is satisfied by that pass.

```text
Disallowed: a generic checklist line is read as a request to write prose.
  "Definition of Done says 'Documentation updated', so the layout page gains a section."
```

What the pull request body itself owes when a change introduces something worth describing in a held
directory is [PR Descriptions](../workflow/pr-descriptions.md), not this page: that rule attaches on
read rather than only where a write lands under a held directory, so it reaches the case this
obligation actually needs: the one where nothing is written in a held directory at all.

## What Reference Scope Does Not Restrict

A reference directory outside the table follows the general placement and prose rules, not this one.
A page the owner has asked for is written in full, with the examples and the sections it needs. And
a correction is never withheld on the grounds that it adds a line: a statement the diff made false
is fixed however many characters the fix takes.
