<!-- Rule-sync: b0d196f58650 -->

# Document Placement

<!-- illustrative-paths: docs/assets docs/business docs/protocols -->

This page argues where a document goes, and why the set of places it can go is deliberately small.

## Content

Placement is decided by one question (what makes the document go out of date), and the zones under
`docs/` exist to answer it. The hard part is not choosing between them; it is resisting the
temptation to add a sixth when a document sits awkwardly in all five.

### What Belongs Here

This page sets how a document is placed, the standard a new top-level zone has to meet, and when a
page that has grown becomes a module of its own.

### What Does Not

Three neighboring subjects are covered elsewhere:

- **The shape an `index.md` takes once a directory exists**:
  [Index Page Structure](./index-pages.md)
- **What may cross between the wiki and the engineering journal once a document is placed**:
  [Zone Separation](./zone-separation.md)
- **The zone definitions themselves**: [docs/index.md](../../../index.md), which is their authority

## The Top-Level Zones Are a Closed Set

Nothing new goes at the root of `docs/`. The zones there are fixed, each states its own boundary,
and `docs/index.md` is the only file at that level.

The reason is that a zone is a claim about a **kind** of document, not about a subject. Zones are
distinguished by how their contents age (edited, superseded, reissued), and that is a short list
because there are only so many ways a document can relate to time. A new subject is not a new kind.
Nearly every "this does not fit anywhere" turns out to be a subject looking for a subdirectory.

A new zone is warranted only for an entire class of document that no existing zone can hold, and the
case has to be made on the aging test, which asks how a document goes out of date, rather than on
the document feeling unlike its neighbors. That is a deliberate decision taken with the repository
owner, never a side effect of filing something.

The cost is what keeps the bar high. A zone costs a boundary statement, an entry in `docs/index.md`,
and a rewrite of every cross-link that moves into it, and once it exists, every future placement
decision has one more plausible-looking answer to weigh. A set of five is navigable; a set of twelve
is a search problem.

## Four of the Five Zones Are Engineering Only

`docs/wiki/`, `docs/engineering-journal/`, `docs/protocols/` and `docs/assets/` hold engineering and
development material and nothing else. `docs/business/` (patents, investor and positioning material,
and finance policy) is the only zone for anything else, and it is narrow on purpose.

The rule earns its place because the shape of a document is a bad guide to its zone, and shape is
what people match on. A finance policy churns, so it looks like a wiki page. A board narrative is
dated and superseded, so it looks like a journal entry. Both would be filed correctly by shape and
wrongly by subject, and the cost is a zone that slowly stops meaning anything: once one
non-engineering document is in the wiki, the next one has a precedent to point at.

So the test is the **subject**, not the author and not the audience:

- A **capture protocol** is written by an operations lead and performed by an operator, and it is
  engineering material, because it produces the take that this repository's ingest pipeline
  validates.
- A **capitalization policy** is written for engineers and read by them, and it is business
  material, because what it governs is the accounting, not the software.

Where a document genuinely has both halves, split it rather than placing the whole thing by its
larger half. A capitalization policy that depends on repository habits, such as how a change is tied
to the issue it delivers, splits that way: the finance body goes in `docs/business/`, and the habits
go in a practices page, where they bind everyone regardless of whether anyone reads the policy.

### The Business Zone Holds Its Named Kinds, Never Their Analogies

Positioning material sits beside patents, investor material and finance policy because the subject
test puts it there: its subject is how the product is presented to a market, the claims it makes and
the competitors it is set against, rather than how the software is built.

Patents, investor and positioning material, and finance policy are the whole of `docs/business/`,
and the zone is never widened by analogy. Every document that is not engineering resembles one of
the named kinds in some respect (a support playbook addresses customers as positioning material
does, a vendor contract carries money as a finance policy does), and each resemblance is an argument
someone could make for filing it in the zone. A zone widened that way grows one plausible step at a
time into the place for anything not about the software. It is the same drift that filing by shape
causes in the engineering zones: once one document is filed by analogy, the next has an analogy to
point at. A document that is neither engineering nor one of the named kinds is the case step 3 of
[Placing a Document](#placing-a-document) settles, by saying so and asking.

```text
Correct: positioning material, one of the kinds the zone names.
  docs/business/competitive-positioning.md

Disallowed: a support playbook, filed by analogy because positioning also addresses customers.
  docs/business/support-playbook.md
```

## Placing a Document

Answer in this order:

1. **What makes it go out of date?** That picks the zone.
2. **Which subdirectory's boundary statement covers it?** Every directory under `docs/` states what
   belongs in it and where the near-misses go. Read the statement rather than inferring from the
   folder name, because the near-miss table is where the genuinely ambiguous cases are already
   settled.
3. **Still nothing fits?** Say so and ask. Do not resolve it by creating a root-level folder.

```text
Correct: a new subject inside the zone its aging behavior selects.
  docs/<zone>/<existing-section>/new-page.md

Disallowed: a root-level folder created because no section felt right.
  docs/new-thing/
```

Step 3 is the one that matters. An unresolved placement is a small, visible problem; a root-level
folder created to make it go away is a permanent one that quietly invites the next person to do the
same.

## Where Design Document Templates Live

A template is edited whenever the shape of a design document changes, so it ages as a living file
rather than as a dated record. Filing it in a journal zone would put a page that is meant to change
among pages that never do, so each template sits under the `templates/` of the skill that creates
its kind, and no zone under `docs/` gains one. The `docs-writing-plan` skill holds the plan folder
and every optional part of a plan, and `docs-writing-spec`, `docs-writing-adr` and
`docs-writing-spike` each hold their one template. The `docs-writing-design` skill routes a request
to the skill that owns it and holds none, because a template kept apart from the skill that copies
it is a second place to keep in step with it.

```text
Correct: the template lives beside the skill that copies it, and the record lands in its zone.
  .claude/skills/docs-writing-spec/templates/spec.md   the template
  docs/<journal-zone>/<kind-folder>/<record>.md        the dated record

Disallowed: the template sits among the records it produces.
  docs/<journal-zone>/<kind-folder>/template.md        the template
  docs/<journal-zone>/<kind-folder>/<record>.md        the dated record
```

## When a Page Becomes a Module

A **module** is a directory holding an `index.md` and the pages it parents. Converting a page into
one is a structural decision, and the question it answers is not "is this file long?" but whether
the page contains more than one thing a reader would look for separately.

Length is the prompt. Seams are the permission. Neither decides alone, and the failure runs in both
directions: a page nobody can navigate, and a module whose children are headings wearing filenames.

### A Split Follows a Classification, Never Length

Most practice pages sit under 225 lines, and a page can run past 400 lines and still be correct as
one page, because every heading is a face of one subject.

**A split is caused by a classification, never by length.** A module divides its pages on an axis,
such as the nodes of a taxonomy, the kinds of thing an explanation is extracted into, the artifacts
a convention covers or the concerns a route renders, and in each case the axis exists first and the
pages fall out of it.

Splitting also does not make anything shorter. A module redistributes a page's content and then adds
an index to it, so the module can come out longer than the page it replaced. What a split buys is
navigability and a boundary statement per page, never brevity.

### The Page-Length Bands

Four bands of page length say how strongly a page's length argues for a split:

| Page length     | What it means                                                               |
| --------------- | --------------------------------------------------------------------------- |
| Under 225 lines | Stays a page, whatever its heading count                                    |
| 225 to 400      | Split only if the seams are clean and each child is substantial             |
| 400 to 600      | On notice. Split unless it is genuinely one subject, and say so if it stays |
| Over 600        | Split, or record in the page why it resists splitting                       |

The bands are read together with the seam test in
[A Seam Is Clean Only If the Child Can Stand Alone](#a-seam-is-clean-only-if-the-child-can-stand-alone),
never on their own. A 500-line page with one subject stays; a 250-line page carrying three unrelated
subjects should already have been three pages.

### A Seam Is Clean Only If the Child Can Stand Alone

The test is the one the corpus already enforces on every directory: **could this section carry its
own `What Belongs Here` and `What Does Not` without repeating its parent's?**

That is a high bar and it is meant to be. A section that cannot state what it excludes is not a
subject but a part of one, and promoting it to a page means a reader who opens it finds an argument
that only makes sense with the page it came from open beside it.

Two signals corroborate the test, and neither is sufficient alone:

- **The child is page-sized.** A prospective child well under 100 lines reads as a heading rather
  than a seam. The exception is a module organized on a taxonomy, where a short child is correct
  because its absence would be a hole in the set.
- **The axis can be named without listing the children.** [Index Page Structure](./index-pages.md)
  requires a `## Structure` section naming the slot rather than enumerating what fills it. If that
  sentence cannot be written, the split has no axis and the pages are an arbitrary partition of one
  argument.

### Finding the Pages Past the On-Notice Band

The pages past the on-notice band are listed by a command rather than by name, since a list of pages
goes stale the change after it is written, and a rule whose own corpus violates it silently teaches
that it is decorative:

```bash
# Pages past the on-notice band, longest first.
git ls-files 'docs/wiki/practices/*.md' | xargs wc -l | sort -rn | awk '$1 > 400 && !/total/'
```

What the command returns are candidates rather than defects until each has been assessed against the
seam test, and whichever way that assessment goes, it belongs in its own change rather than riding
along with an unrelated edit.

## Every Directory Carries a Boundary Statement

A new subdirectory gets its `index.md` before it gets a second page, and it joins its parent's
`## Sections` list in the same change. [Index Page Structure](./index-pages.md) owns the headings
that index carries and the check that holds them.

Writing the boundary statement first is also the cheapest test of whether the directory should
exist: a boundary you cannot state in two sentences is usually a subject that belonged in an
existing section.

Creating a subdirectory also puts the parent's axis on trial. Every index that holds child modules
declares what its children **are**, as a placeholder (`[domain]/`, `[zone]/`), under a
`## Structure` heading that `yarn docs:axes:check` requires, and a new directory either matches that
declaration or proves it wrong. Reconcile the two before the directory lands: a child that fits no
stated axis is the signal that the page belonged inside an existing module, or that the parent has
been organized on an axis nobody wrote down. [Index Page Structure](./index-pages.md) carries the
form and the enforcement.
