<!-- Rule-sync: 3acb3dd7cdd7 -->

# Readability

This page sets the conventions that govern how much a reader must hold in their head to follow a
piece of code.

## Content

Every convention on this page is a lever on working memory. Code is read far more often than it is
written, and almost always by someone with less context than its author had, frequently the author
months later. The measure that matters is not how clever the construction is but how much a reader
has to reconstruct before they can change it safely.

Measuring code by what a reader must reconstruct is what makes the rules on this page non-negotiable
rather than stylistic. A mixed-operator conditional and a same-operator sequence compute the same
value; they do not cost the same to read.

### What Belongs Here

This page sets the rules about the shape of code as a reader encounters it: size, nesting, naming
and novelty.

### What Does Not

Two neighboring subjects have modules of their own:

- **Type-level rules**: [typescript/](./typescript/index.md)
- **The decidable TypeScript form of the branching levers**:
  [Conditional Branching](./typescript/conditional-branching.md)
- **Comment conventions**: [Commenting](./style/commenting/index.md)

## The Levers

These levers each reduce how much a reader must hold in their head at once:

- **Directness**: code is as direct as the number of things that stand between an input and its
  result (bindings, passes over a collection, transforms of a value, operations and operands), and
  among correct forms the one with the fewest is the one to write. Every one is a step the reader
  executes in their head before the result appears, so a form with fewer steps asks less of them
  even when it looks the same size. A body that cannot be held in one glance is doing too much, as
  _Directness Is the Measure_ argues.
- **Conciseness**: conciseness means fewer of those things, never fewer characters. Names stay whole
  descriptive words, and nothing is abbreviated, golfed or made clever to save text, because a short
  form that has to be decoded adds a step where it was meant to remove one.
- **The deletion question**: before adding a binding, a pass, a transform or a branch, ask whether
  the code can reach the result without it. Where no named pattern fits, ask what a reader would
  lose if the line were deleted, and remove a line whose deletion loses nothing.
- **Novelty**: avoid novelty in function shapes, operators and syntactic sugar, and reuse the
  pattern already in the codebase: a clever construction charges every future reader the time to
  decode it, and the author is rarely the one who pays. The lever governs syntax familiarity only,
  and familiar-but-wrong loses to right-but-new: it is never a reason to mirror legacy code where a
  committed rule speaks, nor to skip checking an installed dependency's current documentation for
  the right construct. Where the neighboring code disagrees with the rule or the documentation, the
  rule and the documentation win (`docs/wiki/practices/workflow/rule-precedence.md`).
- **Conditional simplicity**: keep tests short, and prefer a sequence of one logical operator over a
  mix of several. Mixed operators force the reader to recall precedence rules to evaluate an
  expression they only wanted to skim.
- **Nesting**: where deep nesting is genuinely required and forms a clean seam, isolate it in its
  own function. A nested fork is never flattened into joined conditions to save indentation, because
  combinations are the cost and depth is not.
- **Combinations**: the number of combinations of cases a reader holds at one line is the cost.
  Conditions tested side by side at one level multiply it, and a condition nested inside a branch
  only adds. _Combinations Multiply, Nesting Adds_ argues it.
- **Fork first, then nest**: fork on the fact that separates the work, handle each case wholly
  inside its branch, and test a further fact only inside the branch where it matters. A combination
  that cannot happen is never written, and sibling branches stay mutually exclusive, so every input
  takes one path.
- **Raw inputs at the branch**: test raw inputs at the branch, and never fold several into a
  variable for a later condition to read. The variable reaches the reader as one value standing for
  several causes, which the reader expands back into its inputs at every condition that reads it.
- **Extraction on grounds**: a function is extracted for work shared by several paths, at a clean
  seam, or to return a value per path, and a nested test with none of those grounds stays inline. A
  hoisted statement behind a joined condition is never the way to share work, because that condition
  restates its branches' conditions and a branch added later misses the statement. _A Function Is
  Extracted on Three Grounds_ argues it.
- **The open question**: where no named pattern fits, ask how many combinations a reader holds at
  this line and whether another structure holds fewer.
- **Variable distinction**: use descriptive, visually distinct names made of whole words, never a
  single letter for a variable or a parameter, and never shadow a variable. Two similar names in one
  scope are a misreading waiting to happen.
- **Variable liveness**: declare a value close to its use. A variable carried across a function
  boundary stays live in the reader's head for the whole distance.
- **Dependency order**: logic that depends on other logic in the same file sits below what it
  depends on, so the file reads top-down. _Dependency Order in a File_ argues it.
- **File size**: a file has a ceiling, so that it splits along its seams rather than accumulating
  them. _File Size_ argues it.

## Directness Is the Measure

Directness is the one measure the other levers instantiate: the number of things that stand between
an input and its result. A binding, a pass over a collection, a transform of a value, an operation
and an operand each add one, and a reader executes each of them before the result appears. Two forms
that compute the same value differ in cost by that count, so the form with fewer is the one to
write.

Fewer is a count of steps and never of characters. A form that saves text by abbreviating a name,
packing several operations into one clever expression or leaning on an obscure idiom has not removed
a step, because the reader now spends one decoding it. Names stay whole descriptive words for the
same reason: a short name that has to be expanded is a step the full word does not charge.

The measure decides a case no named lever covers. Before adding a binding, a pass, a transform or a
branch, ask whether the code can reach the result without it. Where no named pattern fits, ask what
a reader would lose if the line were deleted, and remove a line whose deletion loses nothing.

## Combinations Multiply, Nesting Adds

A reader of a branching body holds the scenarios the code allows at the line they are reading.
Conditions tested side by side at one level multiply those scenarios: every condition combines with
every other, so the reader considers each combination, including the ones that can never happen. A
condition tested inside a branch only adds, because it applies to that branch alone and the
combinations the outer branch ruled out never appear in the code.

Take three cases, A, B and C, where A involves sub-cases 1 and 2, B involves 1 and 3, and C involves
2 and 4:

| Structure                             | Tests the reader holds               | Combinations left to rule out by hand |
| ------------------------------------- | ------------------------------------ | ------------------------------------- |
| Fork on A, B or C, then test inside   | Three branches of two tests each     | None, since each branch is whole      |
| Joined at the top level, one per pair | Six tests: A1, A2, B1, B3, C2 and C4 | A3, A4, B2, B4, C1 and C3             |

The flat form re-tests the outer fact in every line and leaves the six impossible pairs to the
reader, because nothing in the code says they cannot occur. The nested form holds at any depth, so a
writer nests as many levels as the cases call for before flattening anything into joined conditions.
Indentation depth is never the cost, and a flat structure that saves a level buys it with
combinations.

Every named pattern in the levers above is an instance of one defect, a structure that makes cases
multiply or overlap. A shape that fits no named pattern still gets the open question: how many
combinations does a reader hold at this line, and does another structure hold fewer?

## Dependency Order in a File

Helpers, constants and types are declared above their first consumer. The file then reads top-down:
a reader meets each definition before the code composed from it, and never scrolls down to resolve a
name only to scroll back to where they were.

```typescript
// Correct: the constant, then the helper built on it, then the export composed from both.
const MaxSessionIdleMs = 30 * 60 * 1000;

const isExpired = (session: Session): boolean =>
  Date.now() - session.lastActiveAt.getTime() > MaxSessionIdleMs;

export const partitionSessions = (sessions: readonly Session[]): PartitionedSessions => ({
  active: sessions.filter(session => !isExpired(session)),
  expired: sessions.filter(isExpired),
});
```

```typescript
// Disallowed: the export leans on names declared below it, so the reader hits `isExpired` with no
// definition in sight and has to scroll down mid-read to find out what it means.
export const partitionSessions = (sessions: readonly Session[]): PartitionedSessions => ({
  active: sessions.filter(session => !isExpired(session)),
  expired: sessions.filter(isExpired),
});

const isExpired = (session: Session): boolean =>
  Date.now() - session.lastActiveAt.getTime() > MaxSessionIdleMs;

const MaxSessionIdleMs = 30 * 60 * 1000;
```

The language only partially enforces the order. A module-scope binding evaluated immediately from
above its declaration is a reference error, but a function body that closes over a name declared
further down runs without complaint. That is exactly the case the convention exists for, since every
function here is a `const` bound to an arrow
([Function Declarations](./style/function-declarations.md)) and nothing hoists. The order is
compiler-forced at the seams and a convention everywhere else, and keeping it uniform means the
reader never has to know which case they are in.

## Neighboring Rules

Five subjects the levers touch are argued on pages of their own, because each carries enough cases
and forms that folding it into this page would bury the levers it serves:

- **Source text**: [Source Text](./style/source-text.md) argues, with allowed and disallowed forms,
  for no blank line before a `return` and for the rest of the text that no formatter rewrites.
- **Variable economy**: [Variable Economy](./variable-economy.md) argues, with allowed and
  disallowed forms, what "fewer variables" means in practice (a collection declared as one
  expression rather than a push-accumulator, a value read through its owner rather than aliased into
  a binding, a result returned as the expression that produces it, a loop-invariant condition
  hoisted out of its loop, and the cases where a binding earns its name).
- **Iteration passes**: [Iteration Passes](./iteration-passes.md) argues, with allowed and
  disallowed forms, what "fewer passes" means in practice: work over one source is one pass, and two
  loops over the same collection are collapsed into one that produces every result.
- **Data transformations**: [Data Transformations](./data-transformations.md) argues, with allowed
  and disallowed forms, what "fewer transforms" means in practice: the original model travels
  through a flow unchanged, and a derivation is applied by the last consumer that needs it.
- **Conditional branching**: [Conditional Branching](./typescript/conditional-branching.md) argues
  the decidable TypeScript form of the branching levers above.

## File Size

A source file stays under 500 lines; a test file, under 800.

The number is not a claim that 501 lines is unreadable. It is a forcing function: a file that cannot
grow has to split, and the split happens along the seams the file already has (a service and the
mapper it grew, a component and the three it accumulated) while those seams are still visible. A
file allowed to grow indefinitely does not develop new seams; it dissolves the ones it had, and the
eventual split is archaeology instead of refactoring.

Tests get the larger allowance because a spec file's length tracks the number of cases rather than
the number of concerns, and splitting one by size alone scatters cases that belong together.

<!-- forward-ref: max-lines enablement (no issue filed yet) — eslint `max-lines` -->

> **Forward reference.** Nothing enforces this today. `max-lines` is set to `'off'` in
> `tooling/eslint/src/configs/base/core.mjs`, and its entry in
> `tooling/eslint/src/support/rules/disable-catalog.mjs` is one of the rules catalogued ahead of
> enablement, so a disable directive against it is dead code that itself fails as an unused
> directive. The ceiling binds as a convention until the rule is turned on.

## Less Code, Not More Abstraction

Reducing code and adding abstraction are not the same move, and the second often increases what a
reader must hold. Where a pattern repeats across many lines, find a way to express it in less code.
Where an abstraction exists for exactly one caller, inline it, unless it exists to carry an
explanation that the extraction gate in [Comments](./style/commenting/comments.md) sends to a
declaration. Such a function exists for the explanation rather than for reuse, and inlining it turns
the why back into a comment, which a node file does not admit. Suggest a refactor when it would end
in less code than it started with, and take the correct fix over the simplest one.

Two forms of redundancy are the commonest steps to remove. An operation that a later operation
undoes, or that an earlier one already guarantees, is removed: a value converted to a shape only to
be converted back, a check for a case the type or an earlier guard rules out, and a default applied
to a value that cannot be absent. Each costs the reader a step that changes nothing, and each
suggests a case that cannot happen. A flow that can be stated directly is written as the direct
statement, never as steps that arrive at it, because the steps make the reader derive what the
statement would have said.

### A Function Is Extracted on Three Grounds

A nested test is written inline by default, because a fork inside the branch it applies to adds
combinations rather than multiplying them. A function is extracted where one of three grounds holds,
and a one-caller function that meets the second or the third stays:

1. **Shared by several paths**: paths at any nesting level, adjacent or not, repeat the same logic
   or the same pattern differing only in a value, a member or a narrowed type. One function,
   parameterized by what differs, is called from each path, which removes the repetition without
   merging the paths into one test that joins their conditions. It takes no flag that makes it
   decide again which path called it.
2. **A clean seam**: the outer function cares only about what goes in and what comes out, or its
   body does a great deal and a stretch of it has such a seam. The outer function then supplies the
   inputs and handles the result.
3. **A value per path**: the code would otherwise declare a local and assign or reassign it along
   each path, and a function that returns the value from each path replaces that mutable local.

A nested test with none of these grounds stays inline, since moving it out adds a name and a hop
without removing a combination.
