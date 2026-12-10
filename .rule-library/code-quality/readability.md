---
description:
  'Optimize for the reader: the fewest bindings, passes and transforms, no novelty, nesting before
  joined conditions, distinct names, short variable liveness'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.complexity', 'simplicity.naming', 'simplicity.indirection']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/readability.md -->

# Readability

Optimize for the reader, not the writer. Each lever below cuts how much a reader holds at once:

- **Directness: code is as direct as the number of things that stand between an input and its result
  (bindings, passes over a collection, transforms of a value, operations and operands), so among
  correct forms write the one with the fewest.** A body that cannot be held in one glance is doing
  too much.
- **Conciseness means fewer of those things, never fewer characters.** Names stay whole descriptive
  words, and nothing is abbreviated, golfed or made clever to save text.
- **Before adding a binding, a pass, a transform or a branch, ask whether the code can reach the
  result without it.** Where no named pattern fits, ask what a reader would lose if the line were
  deleted, and remove a line whose deletion loses nothing.
- **Novelty: avoid novelty in function shapes, operators and syntactic sugar, and reuse the pattern
  already in the codebase.** The lever governs syntax familiarity only: it is never a reason to
  mirror legacy code where a rule speaks, nor to skip an installed dependency's current
  documentation. Where neighboring code disagrees with the rule or the documentation, those win
  (`docs/wiki/practices/workflow/rule-precedence.md`).
- **Conditional simplicity: keep tests as short as possible, and prefer a sequence of one logical
  operator over a mix of operators in one conditional.**
- **Nesting: where deep nesting is genuinely required and forms a clean seam, isolate it in its own
  function.**
- **Never flatten a nested fork into joined conditions to save indentation: combinations are the
  cost, not depth.**
- **Combinations: the cost is the number of combinations of cases a reader holds at one line, so
  conditions tested side by side at one level multiply them and a condition nested inside a branch
  only adds.**
- **Fork first on the fact that separates the work, handle each case wholly inside its branch, and
  test a further fact only inside the branch where it matters.**
- **Never write a combination of cases that cannot happen, and keep sibling branches mutually
  exclusive, so every input takes one path.**
- **Test raw inputs at the branch, and never fold several into a variable for a later condition to
  read.**
- **Extract a function for work several paths share, parameterized by what differs and called from
  each path, never hoisted behind a condition that joins theirs.**
- **Extract a function at a clean seam, where the caller needs only inputs and a result.**
- **Return a value from a function on each path rather than reassigning one local along the paths.**
- **A nested test with none of those grounds stays inline.**
- **Where no named pattern fits, ask how many combinations a reader holds at this line and whether
  another structure holds fewer.**
- **Variable distinction: use descriptive, visually distinct names made of whole words.**
- **Never use a single-letter variable or parameter, and never shadow a variable.**
- **Variable liveness: declare a value close to its use, and do not carry one across a function
  boundary when it can be recomputed or passed.**
- **Dependency order: logic that depends on other logic in the same file sits below it; declare
  helpers, constants and types above their first consumer.**

## Neighboring Rules

Five subjects the levers touch are stated in rules of their own:

- **Source text**: `docs/wiki/practices/code-quality/style/source-text.md` sets that no blank line
  comes before a `return`, and the rest of the text no formatter rewrites.
- **Variable economy**: `docs/wiki/practices/code-quality/variable-economy.md` sets what "fewer
  variables" means in practice: a collection declared as one expression rather than a
  push-accumulator, a value read through its owner rather than aliased, a result returned as the
  expression that produces it, a loop-invariant condition hoisted out of its loop, and when a
  binding earns its name.
- **Iteration passes**: `docs/wiki/practices/code-quality/iteration-passes.md` sets what "fewer
  passes" means in practice: work over one source is one pass, and two loops over the same
  collection are collapsed into one that produces every result.
- **Data transformations**: `docs/wiki/practices/code-quality/data-transformations.md` sets what
  "fewer transforms" means in practice: the original model travels through a flow unchanged, and a
  derivation is applied by the last consumer that needs it.
- **Conditional branching**: the decidable TypeScript form of the branching levers is
  `docs/wiki/practices/code-quality/typescript/conditional-branching.md`.

## Less Code, Not More Abstraction

- **Express a pattern that repeats across many lines in less code.**
- **Inline an abstraction that exists for one caller, unless it carries an explanation the
  extraction gate in `docs/wiki/practices/code-quality/style/commenting/comments.md` sends to a
  declaration.**
- **A one-caller function stays where it is a clean seam or returns a value per path.**
- **Remove an operation that a later operation undoes or an earlier one already guarantees**: a
  value converted to a shape only to be converted back, a check for a case the type or an earlier
  guard rules out, a default applied to a value that cannot be absent.
- **Write a flow that can be stated directly as the direct statement, never as steps that arrive at
  it.**
- **Suggest a refactor when it results in less code, and prefer the correct fix over the simplest
  one.**

## File Size

- **A source file stays under 500 lines; a test file, under 800.**
- **Split a file that cannot grow along its natural seams.**

<!-- forward-ref: max-lines enablement (no issue filed yet) — eslint `max-lines` -->

> **Forward reference.** Nothing enforces this today. `max-lines` is `'off'` in
> `tooling/eslint/src/configs/base/core.mjs`, and its entry in
> `tooling/eslint/src/support/rules/disable-catalog.mjs` is catalogued ahead of enablement, so a
> directive against it is dead code. The ceiling binds as a convention until the rule is turned on.
