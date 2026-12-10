<!-- Rule-sync: ed5e11dd9068 -->

# Content Closed to Additions

This page argues why some documents admit a correction and hold a new section for approval, how that
is marked, and what makes the test mechanical rather than a judgment each reader makes differently.

## Content

Two different edits arrive at a finished page under the same description. One says a claim is wrong
and changes it. The other says the page is missing something and adds it. The first is nearly always
right. The second is right most of the time, and on a particular kind of page it is reliably wrong.

The page an addition gets wrong has a set in it (a taxonomy, a closed vocabulary, a table of
reserved names), and the set is fixed somewhere else, usually in a module a check reads. Adding a
row to such a table is not documenting a seventh member; it is _inventing_ one, in the one place
nothing compiles. The table is downstream of a decision, and a page cannot make the decision by
describing it.

An agent is particularly prone to inventing a member, because adding a plausible section reads as
diligence. The marker is how an author says that the page is missing nothing, and
`tooling/docs/src/wiki/hooks/docs-additions/hook.mts` holds a write that adds to a marked page until
the developer approves it.

### What Belongs Here

This page sets how a document is marked closed to additions, what counts as an addition, and who
lifts the marker.

### What Does Not

Five neighboring subjects have pages of their own:

| Not this                                     | It goes here instead                                                  |
| -------------------------------------------- | --------------------------------------------------------------------- |
| Content that is temporarily true             | [Transitional Content](./transitional-content.md)                     |
| A held reference directory's standing policy | [Reference Scope](./reference-scope.md)                               |
| Where a document goes in the first place     | [Document Placement](./document-placement.md)                         |
| The shape an `index.md` follows              | [Index Page Structure](./index-pages.md)                              |
| Declaring a set once so pages can restate it | [One Declaration Per Fact](../code-quality/single-source-of-truth.md) |

## The Additions Marker

The marker is one line, placed before the first heading, and it closes the file it sits in:

```markdown
<!-- additions: closed: the buckets are declared in tooling/monorepo/src/config/component-buckets.mts -->
```

The separator between `closed` and the reason is a colon, because
`docs/wiki/practices/documentation/prose-style.md` bans the em dash in prose and in comments alike.
The hook still reads an em dash or `--` on a marker written before this form, so an existing marker
is not swept and converts when a change edits it, and a new marker is written with the colon.

The same line in a module's `index.md` closes **every page in that module**, which is what makes
closing a taxonomy one edit rather than one per leaf. A pair around a passage closes that passage
alone, and leaves the rest of the page open:

```markdown
<!-- additions: closed: the six sub-types are fixed; a seventh is a decision, not an edit -->

| Sub-type | Folder group |
| -------- | ------------ |

<!-- /additions -->
```

The reason is required, and it carries a real obligation: it names **what fixes the content**, not
that the content is fixed. "This section is complete" restates the marker and tells the next reader
nothing they can act on. "The members are declared in `<module>`" tells them where the decision
lives, which is the only thing they need in order to make it.

## What Counts as an Addition

The test is mechanical, and that is deliberate. A rule phrased as "no substantial new content" is a
rule every reader draws differently, and one an agent can talk itself past. Four writes are held,
and nothing else is:

| The write                                         | Verdict                              |
| ------------------------------------------------- | ------------------------------------ |
| Creates a page in a closed **module**             | Held                                 |
| Introduces a heading the document lacked          | Held                                 |
| Adds a line to a closed **region** that it lacked | Held                                 |
| Lifts, rewrites or removes a marker line          | Held                                 |
| Rewrites a sentence, a table cell or a claim      | Passes                               |
| Restores a lifted marker around the same lines    | Passes                               |
| Deletes content                                   | Passes, as a closure is not a freeze |

```text
Correct: the claim was wrong, and the correction changes it in place.
  - `packages/*` is every reusable package
  + `packages/*` is every reusable package that has reached its target

Disallowed: a new section, in a document whose sections are the set it documents.
  + ## A Seventh Sub-Type
```

A heading is the right proxy for a section because that is what a section _is_ in Markdown, and
because it is the one thing an addition cannot avoid producing. Prose grown a paragraph at a time
inside an existing section is not what the marker is defending against. Such growth is usually the
correction the marker exists to permit.

A region is measured by content rather than by length. It grows by the content lines it gains that
it did not already carry, less the ones it loses, and blank lines and the markers themselves never
count; a fenced line inside a region is content like any other. Counting lines instead would make
two harmless writes look like additions: a rewritten row inside a table, and a marker lifted and put
back around a table that never changed, where the region would read as new the moment its opener
returned. A region whose marker is new in the write is therefore measured against the whole
document, which is what lets the restore pass.

Each region is measured against its own earlier lines rather than against the document, because the
document is the wrong baseline for a region that already existed. Measured against the document, a
row appended just below a region's closer, and the closer then moved down over it, would enter the
region in two writes that each pass, since the row is a line the document already carries.

The count is net within each region, and that is a choice rather than an oversight. A write that
swaps one row for another gains a line and loses one, which is exactly what a rewritten row does,
and nothing in the lines tells the two apart. Holding every write that gains a line would hold every
correction inside a region as well, which the table in this section says passes, so the swap passes
with it. The netting stops at the region's edge: a row deleted from one closed table never pays for
a row added to another. What a region holds is growth.

A marker line lifted, rewritten or removed is held too, and the reason is that a hook sees one write
at a time. A lift, an addition and a restore made as three writes each look harmless on their own
(the addition lands where no marker is, and the restore puts a marker back around lines the document
already carried), so the lift is the only one of the three that shows a closed document being
opened. Holding it there is also exactly what the marker asks for, since lifting it is the author's
call.

Deletion passes deliberately. The marker says the set is fixed elsewhere, so removing something the
declaration no longer carries is the page catching up rather than growing. A marker that blocked
deletion would make a closed page unable to follow the very declaration its reason names.

## Lifting an Additions Marker Is the Author's Call

Where a closed document genuinely needs adding to, the author's call is made at the hook's approval
prompt. The developer approves an addition they asked for and declines anything else, so a requested
row lands at their word and an unrequested one stops where they can see it. Lifting a marker for
good, because the set it closes is no longer fixed, is a change of its own, made by whoever owns the
declaration the reason names.

An agent whose addition nobody asked for **reports the prompt** rather than editing the marker to
get past it. That is the whole mechanism: the marker's value is that it converts an addition from
something a write can do quietly into something a person has to decide, and an agent that lifts the
marker as part of the same change has removed the conversion while appearing to respect it. The hook
holds the marker edit itself for that reason, so lifting a marker to get past the prompt is a second
prompt rather than a way around the first.

`tooling/docs/src/wiki/hooks/docs-additions/hook.mts` enforces the marker, and `DOCS_ADDITIONS_MODE`
is `ask` by default. The marker is an author's decision about one document, so the hook does not
guess the way an advisory hook does when it injects a warning and lets the call run, but it also
cannot tell an addition the developer asked for from one nobody did. A default that denied would
make every requested addition impossible, and the only route through would be writing around the
hook, which teaches the opposite of what the marker is for. Asking puts the decision where the
marker says it belongs. `deny` refuses every addition outright, `warn` injects the reason as context
and lets the write through, and `off` silences the hook. Every hook's switch is
[Hook Overrides](../../reference/ai/settings/hooks/overrides.md).

## An Additions Marker Is Not a Transitional Region

An additions marker and a transitional region look alike and answer opposite questions.

[Transitional Content](./transitional-content.md) governs content that is **temporarily true**: it
describes a state the repository is leaving, its region names a registered condition, and a check
fails once that condition arrives. It expires on its own.

An additions marker governs content that is **settled**: the set it describes is decided, and the
page is complete with respect to it. It expires when somebody decides to unsettle it, which is a
human act with no condition to register.

A region never carries both. Content that is both temporary and closed is temporary: the
transitional region is the stronger statement, because it comes with an expiry that something
checks.
