---
description:
  'No developer name, email or handle appears in a tracked file or outbound text, and work is
  written from the standpoint of any developer who picks it up'
paths:
  - '**/*'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.prose']
  - type: 'hold'
    severity: 'warn'
    when:
      'writing a comment, document, plan or message that attributes a decision or work to a person'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/personal-references.md -->

# Personal References

<!-- illustrative-paths: docs/business -->

A **developer** is anyone who writes, reviews or maintains this repository. A **developer
reference** is a name, email address, handle or any other pointer to one.

## The Requirement

- **No developer reference appears in a tracked file or in outbound text.** The surfaces are code,
  comments, strings, test titles, rule and wiki pages, plans, specs and other design documents, and
  pull request, issue and review text.
- **Write from the standpoint of any developer working on or picking up the work.** "The decision",
  "the plan", "the reviewer" and "the author" replace a name.
- **Omit what cannot be written without the name.** Where a sentence cannot be written without
  naming the person, the sentence or the paragraph is left out.
- **A person the product presents is product content, not a developer reference.** An item, a
  founder shown on a page, and a persona in seed data or a test fixture are written as the product
  needs them.

```text
Disallowed: the decision is attributed to a person, so the sentence reads as theirs alone.
  Alex decided on 2026-11-09 to merge the three phases into one pull request.

Correct: the same decision, stated for whoever picks the work up.
  The three phases merge into one pull request (decided 2026-11-09).
```

## Exceptions

- **`docs/business/`**, the one non-engineering zone, is outside the rule.
- **Third-party licence and vendored attribution text**, and the author fields of dependency
  manifests, stay verbatim because the licence requires them.
- **Git history** is not text in the tree. Commit authors, committers and a person's
  `Co-Authored-By` trailer, which `docs/wiki/practices/workflow/work-attribution.md` keeps, are
  outside the rule.
- **An attributed quotation of a published work in documentation prose** stays, as
  `docs/wiki/practices/code-quality/external-references.md` admits.

## Applying the Convention

- The rule governs new text and text a change already edits. Existing text converts when a change
  edits it and is never swept, per `docs/wiki/practices/workflow/change-scope.md`.
- No hook or validator enforces it, because no pattern over text separates a developer's name from a
  persona's. A reviewer reads it.
