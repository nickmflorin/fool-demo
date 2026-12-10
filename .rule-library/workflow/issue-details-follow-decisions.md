---
description:
  'An issue is never the authority on a design: a decision or a newer plan governs how its outcome
  is reached, an acceptance criterion naming a design choice included, the issue body is amended to
  describe the work and the pull request still closes it, and an outcome left undone is put to the
  developer'
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.commits']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/issue-details-follow-decisions.md -->

# Issue Details Follow Decisions

An issue records a concept and the outcome it wants. Everything it says about how that outcome is
reached was written before the work, so the issue is never the authority on the design: a later
decision outranks it, and the issue is amended to match the work rather than left open beside it.

## The Decision Governs the Work

- **Where a decision made in the session, or a plan newer than the issue, differs from anything the
  issue says about how the outcome is reached, the decision governs the work.** The issue's
  implementation details (a placement, a name, a unit, a shape, a mechanism, an approach, a file)
  give way to it.
- **Choose the most stable, correct and flexible design for the long term, whatever the issue
  says.** What the issue records is never a reason to prefer one design over another, per _The
  Correct Fix Wins_ in `docs/wiki/practices/workflow/agent-behavior.md`.
- **An acceptance criterion that states a design choice is an implementation detail like any
  other.** It gives way to the decision, and the issue's criterion is amended to match the work.

## The Issue Is Amended, Not Abandoned

- **Rewrite the issue's body to describe what the work now does**, a criterion that named a
  superseded design choice included, changing what the decision made false.
- **Leave every true statement in the body as it stands**, per the correction rule in
  `docs/wiki/practices/workflow/agent-behavior.md`.
- **The pull request keeps its closing keyword for the amended issue**, as
  `docs/wiki/practices/workflow/work-attribution.md` requires of every pull request.

## A Superseded Detail Never Keeps an Issue Open

- **Never leave an issue open, or link it from the pull request as `Part of` instead of with a
  closing keyword, because its implementation details were superseded.** That case is reframed by
  amending the issue, never split.
- **`Part of` stays for an issue the pull request only advances**, as
  `.github/pull_request_template.md` gives it, where part of the concept is still to be built.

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

- **Where the work leaves part of what the issue wants undone, rather than reaching it another way,
  that gap is a scope question for the developer, never an amendment.** Scope is the developer's to
  set, never the issue's. It is asked at the end of the turn, per
  `docs/wiki/practices/workflow/questions-to-the-developer.md`.
- **The test is whether the amendment removes an outcome the work still owes, or only restates how
  an outcome is reached.** One that removes an outcome leaves a gap, and is asked as one.
- **A criterion that names a design choice the decision replaced is amended, never asked as a gap.**
