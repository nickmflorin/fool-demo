---
description: 'No switch statement runs over a boolean value; an if or a ternary branches on it'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.typing.exhaustiveness']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/exhaustiveness.md -->

# Boolean Switch Statements

A `boolean` is branched on with an `if` or a ternary. It is not one of the finite types that
`.rule-library/code-quality/typescript/exhaustiveness.md` dispatches over, and no form it allows
puts a boolean in a `switch`.

- **Never write a `switch` over a boolean value, with no exception.** The ban covers `case true` and
  `case false` over a variable, a property, a call or a comparison, together or one label alone. A
  boolean discriminant, such as an `isOk` tag, is a boolean value.

  ```typescript
  // Disallowed: the `switch` spells out an `if` and its `else`.
  const labelOf = (isArchived: boolean): string => {
    switch (isArchived) {
      case true:
        return 'Archived';
      case false:
        return 'Active';
    }
  };

  // Correct: the boolean is the test.
  const labelOf = (isArchived: boolean): string => (isArchived ? 'Archived' : 'Active');
  ```

- **Never write `switch (true)` or `switch (false)` with a condition under each `case`.**

  ```typescript
  // Disallowed: the cases are an `if` chain written as a `switch`.
  const sizeOf = (count: number): string => {
    switch (true) {
      case count === 0:
        return 'empty';
      case count < 10:
        return 'small';
      default:
        return 'large';
    }
  };

  // Correct: each condition is the test of an `if`.
  const sizeOf = (count: number): string => {
    if (count === 0) {
      return 'empty';
    } else if (count < 10) {
      return 'small';
    }
    return 'large';
  };
  ```

- **Never write a `switch` over a nullable boolean, such as `boolean | null`, either: test `null` or
  `undefined` in a guard of its own, then branch on the boolean that is left.**

  ```typescript
  // Disallowed: a third label does not make the `switch` over a boolean allowed.
  const labelOf = (isPublic: boolean | null): string => {
    switch (isPublic) {
      case null:
        return 'Unset';
      case true:
        return 'Public';
      case false:
        return 'Private';
    }
  };

  // Correct: the guard answers `null`, and the boolean that is left is the test.
  const labelOf = (isPublic: boolean | null): string => {
    if (isPublic === null) {
      return 'Unset';
    }
    return isPublic ? 'Public' : 'Private';
  };
  ```
