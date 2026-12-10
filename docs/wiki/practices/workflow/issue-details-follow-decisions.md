<!-- Rule-sync: d85cbef2713d -->

# Issue Details Follow Decisions

This page sets what happens to an issue whose implementation details a later decision has
superseded, an acceptance criterion that names a design choice included. It argues why an issue is
never the authority on a design, and why the issue is amended and closed rather than left open
beside the work that delivered it.

## Content

An issue is written before the work, by someone who knew less than the person doing it will. Its
concept and the outcome it wants are the reason the issue exists, and they hold up. Its mechanics (a
placement, a name, a unit, an approach, a file) are a guess made at filing time, whether they sit in
its description or in an acceptance criterion, and the work can find a better answer once the code
is in front of it. A tracker that treats both halves as equally binding forces a choice between
building the worse design and leaving the issue looking unfinished.

### What Belongs Here

This page sets why nothing an issue says about how its outcome is reached binds the work, how the
issue is amended when a decision supersedes it, how the pull request links the amended issue, and
when a difference from the issue is a dropped outcome rather than an amendment.

### What Does Not

Four neighboring subjects have pages of their own:

- **How a pull request links its issue, and how a milestone closes**:
  [Work Attribution](./work-attribution.md)
- **How an issue or pull request body is written and wrapped**:
  [PR Descriptions](./pr-descriptions.md)
- **What a reviewer says about a change that departs from its issue**:
  [Code Review](./code-review.md)
- **How a scope question is put to the developer**:
  [Questions to the Developer](./questions-to-the-developer.md)

## The Decision Governs the Work

Where a decision made in the session, or a plan newer than the issue, differs from anything the
issue says about how the outcome is reached, the decision governs. The decision was made with the
code in front of it, and the issue's details were not. Following the issue against it ships the
worse design for the sake of matching a document nobody would write that way today.

The issue is therefore never the authority on the design. The design is chosen for being the most
stable, correct and flexible over the long term, on its merits, and what the issue records is never
a reason to prefer one design over another, as _The Correct Fix Wins_ in
[Agent Behavior](./agent-behavior.md) already holds for any record of a current choice. A session
that finds itself dropping what the issue wants, rather than changing how it gets there, has a
different question, covered in _A Gap in the Concept Is a Scope Question_ below.

An acceptance criterion that states a design choice, such as a unit, a name, a shape, a placement or
a mechanism, is the same filing-time guess written into a checklist. Its place in the checklist
gives it no more authority than the description has, so it gives way to the decision like any other
detail, and the issue's criterion is amended to match the work:

```text
Correct: the design settled on the source unit, so the criterion that named the old unit is amended.
  - [ ] Exported times are whole minutes.
  + [ ] Exported times are whole seconds.

Disallowed: the export rounds to minutes because the criterion says so, though the design settled on
the source unit.
    [ ] Exported times are whole minutes.   (kept, and the export converts every time to match it)
```

## The Issue Is Amended, Not Abandoned

The issue's body is rewritten to describe what the work now does, a criterion that named a
superseded design choice included. The amendment is a correction, held to the correction rule in
[Agent Behavior](./agent-behavior.md): it changes what the decision made false and leaves every true
statement as it stands, so the issue's history reads as one continuous intent.

The pull request keeps its closing keyword for the amended issue, as
[Work Attribution](./work-attribution.md) requires of every pull request. The amendment is what
makes that keyword honest: the issue that closes now describes the work that closed it, so a reader
months later finds the shipped design in the issue rather than a design that was never built.

```text
Correct: only the superseded placement changes, and every true statement stays.
  - The export button lives in the shared UI package.
  + The export button lives in the orders page, beside the table it exports.
    Exporting writes every visible column, in the table's current sort order.

Disallowed: the amendment rewrites the whole body, so a true statement of what the work delivers is
lost.
  - The export button lives in the shared UI package.
  - Exporting writes every visible column, in the table's current sort order.
  + The orders page has an export button.
```

## A Superseded Detail Never Keeps an Issue Open

An issue is never left open, and a pull request never links it as `Part of` instead of closing it,
because its implementation details were superseded. Leaving it open records work as unfinished that
is finished. The issue then sits in its milestone as a phantom remainder, keeps the milestone from
closing, and invites a later session to build the superseded design as a follow-up. The case is
reframed by amending the issue, never split into a closed half and an open one.

`Part of` keeps its meaning for an issue the pull request only advances, as
`.github/pull_request_template.md` gives it: part of the concept is still to be built. Reserving it
for that case keeps the link honest in both directions, since an open issue then always means owed
work.

```text
Correct: the session placed the button in the app, not the shared package the issue named, so the
issue is reframed and the pull request closes it.
  mcp__github__issue_write   method: update   issue_number: 424   body: <the concept, described as built>
  PR body: "Closes #424 (export an order list as CSV)"

Disallowed: the issue's superseded placement keeps it open beside work that delivered its concept.
  PR body: "Part of #424 (export an order list as CSV). The issue asked for the button in the shared
  package; it is in the app."
```

## A Gap in the Concept Is a Scope Question

Where the work leaves part of what the issue wants undone, rather than reaching it another way, that
gap is a scope question for the developer, never an amendment. An outcome dropped is a different
change from a design replaced: scope is the developer's to set, and neither the issue nor the
session sets it. Rewriting the issue to match what was built would close an outcome nobody chose to
drop under a description that hides it. The question goes to the developer at the end of the turn,
as [Questions to the Developer](./questions-to-the-developer.md) sets out, and the developer decides
whether the rest is done now, filed or dropped.

The test that separates the two cases is whether the amendment removes an outcome the work still
owes, or only restates how an outcome is reached. A criterion that names a design choice the
decision replaced only restates how, so it is amended and never asked as a gap, and an amendment
that would remove an outcome is a gap and is asked as one.

```text
Correct: the work exports the visible columns but not the sort order, so the gap is asked.
  "The export writes every visible column but ignores the table's sort order, which the issue asks
   for. Sort the export in this pull request, file it, or drop the criterion?"

Disallowed: the criterion the work skipped is deleted from the issue, so the pull request can close
it.
  mcp__github__issue_write   method: update   body: <the concept, with the sort-order criterion removed>
  PR body: "Closes #424 (export an order list as CSV)"
```
