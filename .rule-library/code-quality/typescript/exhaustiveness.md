---
description:
  'Branching on a finite type is compiler-verified over every member, by record lookup first, with a
  rule for each construct'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.typing.exhaustiveness', 'security.input']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/exhaustiveness.md -->

# Exhaustiveness

Any conditional branching on a **finite** type (a string- or number-literal union, an `enum`, a
discriminated union's tag other than a boolean one) handles every member in a form the compiler
verifies. Adding or removing a member must be a **compile error at every branch site**.

## The Rules for Each Construct

| Rule                                                                                 | Governs                                                             |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| `.rule-library/code-quality/typescript/exhaustiveness/finite-member-comparisons.md`  | A comparison or membership test against a member                    |
| `.rule-library/code-quality/typescript/exhaustiveness/finite-dispatch-statements.md` | An `if` chain or a `switch` over the members, and the `never` guard |
| `.rule-library/code-quality/typescript/exhaustiveness/union-keyed-lookup-records.md` | A lookup object keyed by the union                                  |
| `.rule-library/code-quality/typescript/exhaustiveness/union-subset-types.md`         | A type naming a subset of a union                                   |
| `.rule-library/code-quality/typescript/exhaustiveness/validated-finite-dispatch.md`  | A guard before a dispatch on a value outside the handled members    |
| `.rule-library/code-quality/typescript/exhaustiveness/boolean-switch-statements.md`  | A `switch` statement over a boolean                                 |

## The Ordered Preference

The three approaches are not interchangeable, and each is used in this order:

1. **Use a lookup record keyed by the union whenever each member maps to a value that is the
   result.** Where the value would be tested by a condition, item 2 applies instead.
2. **Use a function whose return annotation excludes `undefined`, dispatching with a `switch`,
   whenever the members carry logic.** A missing member reports
   `Function lacks ending return statement and return type does not include 'undefined'`.
3. **Use a `switch` with a `never` guard only where neither of the above can apply.**

Approach 1 is the lookup-record rule, and Approaches 2 and 3 are in the dispatch-statement rule.

## A Function Is Typed Against the Members It Handles

- **Type a function against the members it handles rather than accepting the full union and handling
  the remainder with a fallback.**
- **The caller owns the narrowing, and the callee needs no defensive branch.**

## Where This Does Not Apply

- **A value typed `string`, `number` or an open-ended branded string has no enumerable member set,
  so a `default` or final `else` is expected.**
- **If a value that ought to be finite is typed `string`, give it a finite type rather than
  accepting the fallthrough.**

## Applying the Convention

- **Adding a member to a union brings every conditional site over that union into conformance in the
  same change.**

How the guard and the union are declared is
`docs/wiki/practices/code-quality/typescript/type-guards.md`.
