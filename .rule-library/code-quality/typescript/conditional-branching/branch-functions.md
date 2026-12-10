---
description:
  'Work inside a branch stays inline by default, and a function is called for where paths share it,
  where the caller needs only its result, or where returning a value per path replaces a reassigned
  local; an extraction on none of those grounds is allowed and never required'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.complexity', 'simplicity.redundancy']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/conditional-branching.md -->

# Branch Functions

The work inside a branch stays inline by default, and a nested test is written in the branch it
matters to. A function is called for on three grounds, each of which keeps the combinations a reader
holds at a line small without joining the paths back together. An extraction on none of them is
allowed and never required.

## Three Grounds for a Function

- **Extract one function where several paths, at any nesting level and not necessarily adjacent,
  repeat the same logic or the same pattern differing only in a value, a member or a narrowed
  type.** The function takes what differs as a parameter, and each path calls it.
- **Extract a function where the caller needs only its inputs and its result and nothing about how
  the result is produced.** That covers a stretch of a large body with such a seam, and the caller
  then supplies the inputs and handles the result.
- **Return a value from each path of a function, in place of a local declared and reassigned along
  the paths.**

```typescript
// Disallowed: `label` is declared once and reassigned along each path, so every reader tracks which
// assignment ran last.
const labelOf = (session: Session): string => {
  let label = 'Scheduled';
  if (session.endedAt !== null) {
    label = 'Ended';
  } else if (session.startedAt !== null) {
    label = 'In progress';
  }
  return label;
};

// Correct: each path returns its value, so nothing is reassigned.
const labelOf = (session: Session): string => {
  if (session.endedAt !== null) {
    return 'Ended';
  }
  if (session.startedAt !== null) {
    return 'In progress';
  }
  return 'Scheduled';
};
```

- **A nested test that meets none of the three grounds may stay inline in its branch.** Extracting
  it is allowed and never required.

## What an Extracted Function Takes and Returns

- **What a function a branch calls takes and returns is
  `.rule-library/code-quality/typescript/conditional-branching/branch-function-results.md`'s.**

## No Hoisted Shared Step

- **A step several paths share is never written once outside them behind a test that joins their
  conditions.** Each path calls the function, and the repeated call is correct.

```typescript
// Disallowed: the audit entry is written once, behind a test that joins two branches' conditions.
if (refund.isPartial) {
  debit(refund);
} else if (refund.isDisputed) {
  openDispute(refund);
}
if (refund.isPartial || refund.isDisputed) {
  audit(refund);
}

// Correct: each branch that needs the entry calls the shared function itself.
if (refund.isPartial) {
  debit(refund);
  audit(refund);
} else if (refund.isDisputed) {
  openDispute(refund);
  audit(refund);
}
```

## Applying the Convention

- **New code conforms, and an existing function converts in a change that already edits it, never in
  a sweep**, per `docs/wiki/practices/workflow/change-scope.md`.
- **A test file is outside this rule.**
