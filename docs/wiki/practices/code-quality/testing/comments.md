<!-- Rule-sync: 7f3dbe121c5c -->

# Comments in a Spec File

A spec file takes no comment, and a doc only on a constant whose value carries a constraint both
non-obvious and unstated by the code.

## Content

A test is the most literal statement of its own behavior that exists, and it arrives with three
carriers for meaning already in place. The title says what the behavior is. A named declaration says
what a value is. The `expect` says what the outcome is. Everything a comment in a spec has ever
tried to say belongs to one of those three, which is why the repair for a comment is never the
comment: it is a better title, a name for the value, or an assertion that states the outcome rather
than hinting at it.

This page narrows [Comments and Deferred Work](../style/commenting/comments.md) inside a spec file,
and it contradicts nothing there. That page's third exemption admits a comment documenting a test
case's context where nothing in the test can carry it, held to the strictest bar in the module. In a
spec file something always can (the title carries the condition the case stands in for, and a
constant carries the value whose choice is the constraint), so the bar is never met, and the
exemption admits nothing here.

### What Belongs Here

This page sets what a spec file may and may not carry as a comment or a doc, and where the meaning a
comment was reaching for goes instead.

### What Does Not

Three neighboring subjects have pages of their own:

- **How a spec is placed, divided and named**: [Spec Structure](./spec-structure.md)
- **What a doc says once it is earned**: [What a Block Says](../style/commenting/jsdoc/content.md)
- **The pragma directives that use comment syntax without being comments**:
  [Escape Hatches](../guardrails/escape-hatches.md), and [Spelling](../guardrails/spelling.md) for a
  `cspell:` directive

## The Three Shapes That Are Out

Three comment shapes account for nearly every comment written into a spec, and each restates a line
the reader is about to read:

- **`// Arrange`, `// Act`, `// Assert`**: the phases of a test are its structure, visible in the
  order of its lines. A label on each is the banner defect at test scale: it describes the file's
  layout rather than the code, and it is wrong the moment a case has two acts.
- **A comment above a mock, a `beforeEach` or a fixture**: what the arrangement sets up is what the
  code beneath it does, line by line. Why the case exists is the title's job, and a comment doing it
  instead is a title that was not written.
- **A comment restating the expectation beneath it**: `// the roster is empty` above
  `expect(roster).toStrictEqual([])` says what the assertion says, in a form nothing checks.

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
```

```typescript
// Correct: the title carries the behavior, the declarations carry what each value is, and the
// assertion carries the outcome. Nothing is left for a comment to say.
it('drops a moment whose speaker left the room', () => {
  const sitting = createSitting({ speakers: ['item', 'guest'] });
  const moments = alignMoments(sitting, [departure('guest', DepartureStampDelayMs)]);
  expect(moments).toStrictEqual([]);
});
```

The second example is not the first with its comments deleted. The `400` became a name, because the
value was the one thing in the case a reader could not have reconstructed, and the name is where the
reader meets that.

## Where a Constraint Goes

A fixture value that is not arbitrary carries a constraint the code does not state: a delay inside
the window the capture agent stamps, a payload one byte past a limit, a date on the far side of a
cutover. That constraint is a why in the sense
[What a Block Says](../style/commenting/jsdoc/content.md) fixes: it comes from outside the
repository, and a reader who did not know it would widen the gap or shrink the payload and test
nothing. It goes on a named constant as a doc, at the top of the spec, where every case that uses
the value meets it and no case has to repeat it.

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

Nothing else in a spec takes a block. A `describe` and an `it` carry their behavior in the title,
and a block above either competes with it. A test component, a fixture and a factory are read by
whoever is already reading the suite, with the cases that use them a few lines away, so a block on
one describes what those cases show. Each of these is deleted rather than improved, on the floor
`jsdoc/informative-docs` applies in source: a block that says what the declaration says is not a
draft to expand.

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

The rest of the commenting contract holds in a spec unchanged. A pragma directive (an ESLint
directive, a coverage pragma, a `cspell:` directive) is a machine-readable instruction rather than a
comment, and [Escape Hatches](../guardrails/escape-hatches.md) fixes its form, and
[Spelling](../guardrails/spelling.md) a `cspell:` directive's. A doc that does survive is held to
every rule in [Format](../style/commenting/jsdoc/format.md), wrapped by hand at 100 characters like
any other.

## Why the Bar Is Absolute in a Spec File

[Comments and Deferred Work](../style/commenting/comments.md) leaves a comment as the last resort,
and in a node file it hardens that into a prohibition with three exemptions, because a declaration
is always available to carry the explanation. A spec file is the case where that argument is
strongest. Its whole content is arrangement, action and assertion, and every one of those has a
carrier built into the test runner's vocabulary (the title, the binding, the matcher). There is no
relationship between statements that a name cannot span, because a test that needs one is a test
doing two things, and [Spec Structure](./spec-structure.md) splits it.

What the discipline buys is a suite whose every line is checked. A title is what the failure output
prints; a named constant is what the compiler types; an assertion is what the runner evaluates. A
comment is the one form in the file that nothing reads, and a suite that leans on it is documenting
its behavior in the one place a change cannot be caught.

## Applying the Convention

A case a change touches loses all of its comments, `// Arrange` labels and narrated fixtures
included, not only those on the lines the change edits, and the values they were explaining become
the constants this page describes.
