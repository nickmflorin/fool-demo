---
description:
  'A changed test file or file of shared test machinery, read for what the change does to the safety
  net: an assertion that hides a fixture mismatch, a lint suppression, a test skipped or deleted, an
  assertion weakened, a test asserting the implementation, and a change to the machinery every suite
  shares'
paths:
  - '<spec-file>'
  - '**/tests/**'
  - '**/vitest.config.*'
  - 'tooling/testing/**'
select:
  anticipates: ['**/*.e2e-spec.*', '**/*.integration-spec.*']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['testing', 'correctness.typing']
    severity:
      - when:
          - '**/*.test.*'
          - '**/*.spec.*'
          - '**/*.e2e-spec.*'
          - '**/*.integration-spec.*'
          - '**/tests/**'
          - '**/vitest.config.*'
          - 'tooling/testing/**'
        min: 'nit'
        max: 'blocking'
    grounded-in:
      - 'docs/wiki/practices/code-quality/testing/safety-standards.md'
      - 'docs/wiki/practices/code-quality/testing/assertion-style.md'
      - 'docs/wiki/practices/code-quality/guardrails/escape-hatches.md'
      - 'docs/wiki/practices/monorepo/structure/testing.md'
---

# The Test Review Lens

The test reviewer applies this lens to each changed test file the review's lenses read, and the main
review applies it to each changed file of the machinery every suite shares. It asks what the change
does to the protection the suite gives: whether a mismatch is now hidden, a behavior is now
unpinned, or every suite now runs differently.

## The Checks

Each row is a question the reviewer rules on for every file it reads. A row's Rule column names the
rule that already governs it, and that rule decides the finding where it speaks; this lens adds only
the question.

| Id  | Question                                                                                                                                 | What counts as a finding                                                                                                                                                     | Rule                                                                                                                            |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| S1  | Does a type assertion (`as X`, `as unknown as Y`, `@ts-expect-error`, `@ts-ignore`) hide a mismatch between a fixture and the real type? | An assertion that compiles a fixture the real type would refuse, where the fixture could be built to the type or a typed factory could build it                              | `docs/wiki/practices/code-quality/testing/safety-standards.md`                                                                  |
| S2  | Does the change add a lint suppression, and is the suppressed rule's finding real?                                                       | A suppression whose rule reports a real defect in the test, or one without the target and reason the disable policy asks for                                                 | `docs/wiki/practices/code-quality/testing/safety-standards.md`, `docs/wiki/practices/code-quality/guardrails/escape-hatches.md` |
| S3  | Is a test skipped, marked todo or deleted, and is the behavior it pinned still covered?                                                  | A behavior the removed test pinned that no test in the diff still pins, while the code that has the behavior stays                                                           | This lens                                                                                                                       |
| S4  | Is an assertion weakened?                                                                                                                | An exact match loosened to a partial one, an expectation removed, or a thrown error no longer checked, where the behavior it pinned did not change                           | `docs/wiki/practices/code-quality/testing/assertion-style.md`, for when a partial match is correct                              |
| S5  | Does a test assert the implementation where it could assert the behavior a caller sees?                                                  | An assertion on a mock's call sequence or a private shape, where the result a caller reads would pin the same behavior                                                       | This lens                                                                                                                       |
| S6  | Does the change alter shared test machinery?                                                                                             | A change to a runner config, a shared setup file or a shared helper that changes what every suite using it does, where the diff does not show it is intended for all of them | `docs/wiki/practices/monorepo/structure/testing.md`, for where a workspace's runner is configured                               |

- **A finding names its check id** beside the rule it cites, or names this lens where the Rule
  column does.
- **S3 and S4 are judged against the source the diff changes.** A test removed or weakened together
  with the behavior it pinned is no finding.
- **S6 is ruled on for every shared file the change touches**, since one such change reaches suites
  the diff does not show.

### A Fixture Mismatch Hidden by an Assertion

An S1 finding is a fixture that compiles only because an assertion silences the type that would
refuse it:

```typescript
interface Order {
  readonly currency: string;
  readonly total: number;
}

// Disallowed: the assertion compiles a fixture that lacks `currency`.
const order = { total: 40 } as Order;

// Correct: the fixture is built to the type, so a missing member fails to compile.
const order: Order = { currency: 'EUR', total: 40 };
```

### A Weakened Assertion Over Unchanged Behavior

An S4 finding is an expectation that accepts more than it did, in a diff that leaves the behavior it
pinned alone:

```typescript
it('summarizes an order', () => {
  // Disallowed: the exact match is loosened to a partial one, so a wrong total now passes.
  expect(summarize(order)).toMatchObject({ currency: 'EUR' });

  // Correct: the exact match still pins every member the caller reads.
  expect(summarize(order)).toStrictEqual({ currency: 'EUR', total: 40 });
});
```
