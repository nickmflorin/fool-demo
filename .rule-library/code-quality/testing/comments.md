---
description:
  'A spec file takes no comment, and a doc only on a constant whose value carries a constraint both
  non-obvious and unstated by the code'
paths:
  - '<spec-file>'
select:
  acts: ['design-document']
  text: ['comment', 'jsdoc']
binds:
  contexts:
    - 'main'
    - 'prose-writer'
    - 'references-sweeper'
    - 'rules-condenser'
    - 'comment-judge'
    - 'jsdoc-rewriter'
    - 'prose-rewriter'
enforcement:
  - type: 'tool'
    by: ['eslint:jsdoc/informative-docs']
    covers: 'partial'
  - type: 'review'
    'on': ['tests']
    reviewers: ['claude']
    classifications: ['documentation.comments', 'testing.structure']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/testing/comments.md -->

# Comments in a Spec File

A spec file takes no comment, and a doc only where a constraint is both non-obvious and unstated by
the code. A test's meaning is carried by the title (the behavior), a named declaration (what a value
is) and the `expect` (the outcome). A comment in a spec is a sentence one of those should have
carried, and the repair is the title, the name or the assertion, never the comment.

This narrows `docs/wiki/practices/code-quality/style/commenting/comments.md` inside a spec file. Its
third exemption admits a comment documenting a test case's context where nothing in the test can
carry it; in a spec file something always can, so the exemption's bar is never met and the comment
is not written.

## The Three Shapes That Are Out

- **Never write `// Arrange`, `// Act` or `// Assert`.** The phases are the order of the lines; a
  label on each is the banner defect at test scale.
- **Never write a comment above a mock, a `beforeEach` or a fixture.** What the arrangement sets up
  is what the code beneath it does; why the case exists is the title's job.
- **Never write a comment restating the expectation beneath it.** `// the roster is empty` above
  `expect(roster).toStrictEqual([])` says what the assertion says.

```typescript
// Disallowed: every comment restates a line the reader is about to read.
it('drops a moment whose speaker left the room', () => {
  // Arrange: a sitting with two speakers, one of whom departs.
  const sitting = createSitting({ speakers: ['item', 'guest'] });
  // Act
  const moments = alignMoments(sitting, [departure('guest', 400)]);
  // Assert: the guest's moment is gone.
  expect(moments).toStrictEqual([]);
});

// Correct: the title carries the behavior, the declarations carry what each value is, and the
// assertion carries the outcome. Nothing is left for a comment to say.
it('drops a moment whose speaker left the room', () => {
  const sitting = createSitting({ speakers: ['item', 'guest'] });
  const moments = alignMoments(sitting, [departure('guest', DepartureStampDelayMs)]);
  expect(moments).toStrictEqual([]);
});
```

## Where a Constraint Goes

- **A fixture value that carries a constraint the code does not state goes on a named constant as a
  doc, at the top of the spec, where every case that uses the value meets it.**

A fixture value that is not arbitrary (a delay inside the window the capture agent stamps, a size
one byte past a limit) carries a constraint the code does not state. That constraint is a why in the
sense `docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md` fixes: from outside the
repository, and something a reader would get wrong without it. It goes on a named constant as a doc,
at the top of the spec, where every case that uses the value meets it.

```typescript
// Correct: the value's choice is the constraint, and the doc on the constant is the only block in
// the file.
/**
 * Defines the delay between a participant's last frame and the departure the capture agent stamps.
 *
 * The agent stamps a departure 400 ms after the last frame, so a fixture inside that window is the
 * case operators hit and a wider gap tests nothing.
 */
const DepartureStampDelayMs = 400;

it('drops a moment whose speaker left the room', () => {
  /* ... */
  const moments = alignMoments(sitting, [departure('guest', DepartureStampDelayMs)]);
  /* ... */
});

// Disallowed: the constraint is a comment inside one case, so every other case that uses the value
// repeats it or goes without it.
it('drops a moment whose speaker left the room', () => {
  /* ... */
  // The agent stamps a departure 400 ms after the last frame, so this gap stays inside it.
  const moments = alignMoments(sitting, [departure('guest', 400)]);
  /* ... */
});
```

- **Put no block on a `describe`, an `it`, a test component, a fixture or a factory; a block on any
  of them is deleted, not improved.**

Nothing else in a spec takes a block. A `describe` and an `it` carry their behavior in the title,
and a test component, a fixture and a factory are read beside the cases that use them. A block on
any of them is deleted, not improved, on the same floor `jsdoc/informative-docs` applies in source.

```typescript
// Disallowed: each block says what the title or the body beneath it says.
/**
 * Tests the moment aligner.
 */
describe('alignMoments', () => {
  /**
   * Builds a sitting with the given speakers.
   */
  const createSitting = (options: SittingOptions): Sitting => {
    /* ... */
  };
});

// Correct: the title and the name carry what the blocks restated.
describe('alignMoments', () => {
  const createSitting = (options: SittingOptions): Sitting => {
    /* ... */
  };
});
```

The rest of the contract is unchanged:

- A pragma directive (an ESLint directive, a coverage pragma, a `cspell:` directive) is a
  machine-readable instruction rather than a comment.
  `docs/wiki/practices/code-quality/guardrails/escape-hatches.md` fixes its form, and
  `docs/wiki/practices/code-quality/guardrails/spelling.md` a `cspell:` directive's.
- **A doc that survives is held to every rule in
  `docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md`.**

## Applying the Convention

- **A case a change touches loses all of its comments, `// Arrange` labels and narrated fixtures
  included, not only those on the lines it edits.**
