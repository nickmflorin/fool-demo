---
description:
  'The one lens that owns control flow and data flow: every function a change adds or changes, asked
  whether a more direct way reaches the same result with fewer bindings, passes, transforms,
  operations, branch combinations or values standing in for a case, including by reshaping the layer
  the change was added onto'
paths:
  - '**/*.<js-ts>'
select: {}
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications:
      - 'simplicity.complexity'
      - 'simplicity.economy'
      - 'simplicity.indirection'
      - 'simplicity.redundancy'
    severity:
      - when:
          - '**/*.ts'
          - '**/*.tsx'
          - '**/*.mts'
          - '**/*.cts'
          - '**/*.js'
          - '**/*.jsx'
          - '**/*.mjs'
          - '**/*.cjs'
        min: 'nit'
        max: 'fix'
    grounded-in:
      - 'docs/wiki/practices/code-quality/readability.md'
      - 'docs/wiki/practices/code-quality/variable-economy.md'
      - 'docs/wiki/practices/code-quality/iteration-passes.md'
      - 'docs/wiki/practices/code-quality/data-transformations.md'
      - 'docs/wiki/practices/code-quality/spread-order.md'
      - 'docs/wiki/practices/code-quality/typescript/conditional-branching.md'
      - '.rule-library/code-quality/typescript/conditional-branching.md'
      - '.rule-library/code-quality/typescript/conditional-branching/exclusive-branch-paths.md'
      - '.rule-library/code-quality/typescript/conditional-branching/case-stand-in-values.md'
      - '.rule-library/code-quality/typescript/conditional-branching/narrowing-check-stand-ins.md'
      - '.rule-library/code-quality/typescript/conditional-branching/branch-functions.md'
      - '.rule-library/code-quality/typescript/conditional-branching/branch-function-results.md'
      - 'docs/wiki/practices/code-quality/typescript/type-coercion.md'
      - 'docs/wiki/practices/workflow/code-review.md'
---

# Simplicity Is Reviewed as a More Direct Form

This lens is the one review lens that owns how code flows: the structure of its branches, values
standing in for a case, the functions a branch calls and what they return, passes over a collection,
data transformations, bindings, redundant operations and readability. It asks one question of every
function the diff adds or changes: is there a more direct way to reach the same result, with fewer
bindings, passes, transforms, operations, branch combinations or stand-in values between the input
and the result? Every row below is a place the question is asked, and a case no row lists is ruled
by the question itself.

- **The TypeScript lens, `.rule-library/review-focus/typescript.md`, keeps only what the types
  say.** Of branching, its check T13 keeps a boolean standing in for a narrowing check, a local
  copying a binding a guard already narrowed and a branch nothing can reach, and its check T11 keeps
  branching over a finite type. Every other branching question is this lens's.
- **Conciseness here is never fewer characters.** It is fewer operands, fewer variables and
  intermediate variables, more inlining, no redundant or unnecessary logic flow, fewer operations
  and fewer transforms.
- **The reviewer answers by writing the more direct form**, never by sensing that one exists. A
  finding with no rewritten form is not raised.
- **The answer may change the surrounding layers.** Where the direct form needs the function the
  change sits in, or a layer around it, reshaped, that is the finding, and the layer is named.

## The Rows It Rules On

Each row names the place the question is asked, what to look for, and the rule that grounds it by
repo-root path. A row nothing in the diff trips is ruled "not applicable" rather than skipped.

| Row                      | Look for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Grounded in                                                                              |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Bindings                 | An intermediate variable that only feeds the next line, an alias, a destructure of a value already bound                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `.rule-library/code-quality/variable-economy.md`                                         |
| Passes                   | Two loops or chains over one source, a `filter` feeding a `map`, a collection built to be tested                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `.rule-library/code-quality/iteration-passes.md`                                         |
| Transforms               | A derivation applied before its last consumer, a type declared as the model plus something added, a default applied early, a value shaped twice, an input mutated, a `let` reassigned along paths; a fresh read of a record falling back to an earlier copy of it, whether by `??`, `\|\|`, a ternary or a reassignment                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `.rule-library/code-quality/data-transformations.md`                                     |
| Redundant operations     | An operation a later one undoes or an earlier one guarantees, a check the type rules out, a flow written as steps that arrive at a statement that could be made directly                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `.rule-library/code-quality/readability.md`                                              |
| Branch tree              | A deciding body not shaped as a top-down tree on one fact per level; a flat run of conditionals, or sibling conditions, enumerating combinations of facts where one fact could fork the work first, so conditions joined at one level multiply the cases a reader holds; a branch testing several facts to learn one; an operand tested by two sibling statements where either joins it with another; a combination that cannot happen                                                                                                                                                                                                                                                                                                                                                                                                                      | `.rule-library/code-quality/typescript/conditional-branching/exclusive-branch-paths.md`  |
| One conditional          | Mutually exclusive conditions written as independent `if` statements accumulating into a mutable local; one decision split across a precomputed boolean and a later test; an early exit folded into a ternary                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `.rule-library/code-quality/typescript/conditional-branching.md`                         |
| Case stand-ins           | A branch testing a value computed from the fact that tells the cases apart rather than the fact itself, as a test of `x === null` (or `undefined`, `false`, `.length === 0`, `=== ''`) where `x` was computed from an input the function still holds; a case stored as a `null`, an `undefined`, a `false`, an empty string, an empty collection or a default for a later test to read back, as a local, a returned value, an argument or a field; a ternary, `&&` or `??` that produces `null` on one side and whose result a later `if` tests; a value tested and then used on its real side whose empty side exists only to be tested; a helper whose result is only tested; a later re-test of the original input beside the test of the derived value; a value that is `null` for two different reasons                                                | `.rule-library/code-quality/typescript/conditional-branching/case-stand-in-values.md`    |
| Condition locals         | A local joining two or more inputs with `&&`, `\|\|`, `??` or a ternary where every reader is a condition                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `.rule-library/code-quality/typescript/conditional-branching/case-stand-in-values.md`    |
| Branch functions         | Logic repeated across branches rather than one function parameterized by what differs; a flag making that function decide the branch again; a step shared by branches hoisted behind a test that joins their conditions                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `.rule-library/code-quality/typescript/conditional-branching/branch-functions.md`        |
| Branch function results  | A function returning `null` for some members of a union rather than a parameter typed to the members it serves, as a `switch` that returns `null` for some members while its caller does those members' work behind a test of the `null`; a function returning one value where only it learns which case happened and its caller acts differently on each, rather than a union with one member per case the caller dispatches over with a `switch`, as a caller that tests a result and then the input again to learn which case produced it; a caller that turns a case it cannot act on into a `null` of its own, as a chain of functions each returning the callee's `null` as its own; a caller whose next step claims the effect a call reports on, as a reply that an item was recorded or a mark that work was processed, without testing the report | `.rule-library/code-quality/typescript/conditional-branching/branch-function-results.md` |
| Validation beside schema | A check, trim, coercion or default written next to a parse that a schema could own                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `.rule-library/code-quality/typescript/type-coercion/schema-owned-validation.md`         |
| Spread order             | A spread order that restates a key or fights itself                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `.rule-library/code-quality/spread-order.md`                                             |
| The surrounding layer    | A parameter threaded through layers that do not use it, a special case bolted beside a general path, a new branch at the top of a function that should have been restructured, a wrapper around code that should have been rewritten                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | The question above; no rule lists it, and this lens is its authority                     |

Every row but the last rules on what a function does with its inputs. The last row rules on whether
the function the change was added onto still has the shape the change needs, and it is the row a
review of the diff's lines alone never reaches.

```typescript
// Disallowed: two bindings and two passes between the input and the result.
const active = users.filter(user => user.active);
const names = active.map(user => user.name);
return names;

// Correct: one pass, no binding. The count that drops is two bindings and one pass.
return users.flatMap(user => (user.active ? [user.name] : []));
```

## The Lens Reaches Past the Diff's Lines

- **The lens rules on code the diff did not touch where the diff builds on it**: the function the
  change sits in, the functions it calls into or is called through, and the types it extends.
- **It does not range over unrelated code in the same file.** A function the change neither sits in,
  calls nor is called through is outside it.
- **A change that adds one more case to an existing chain of empty-value returns, or one more test
  of a stand-in, is a finding on the chain**, because the rule requires the change to restructure
  what it passes through. The finding is anchored on the line the diff adds, and it names the
  functions of the chain the diff does not touch as the layers to reshape. Those are functions the
  change is called through, so they are inside the lens under the first bullet.

## What This Lens Does Not Raise

- **A shorter name.** The length of a name is not a count this lens reduces.
- **A denser one-liner that nests one multi-line expression in another**, since it trades a binding
  for a harder read.
- **A fold that buries a condition**, so that the reader can no longer see what decides the result.
- **Anything a formatter or the linter's fixer resolves.**
- **A rewrite that changes behavior.** The direct form reaches the same result for every input the
  original handled.
- **An absence that is a fact of the data, with one meaning, tested once where the code first has
  it**: a lookup that found nothing, a filter that matched nothing, an optional field or a nullable
  column. A collection or a string derived from data and tested for emptiness to choose a render or
  an exit is this absence, per "What Is Not a Stand-In" in
  `.rule-library/code-quality/typescript/conditional-branching/case-stand-in-values.md`.
- **An input whose own type tells an absent value from an explicit `null`**, as an optional
  parameter that also accepts `null` does.
- **A function returning a value or `null` where the `null` has one meaning and no caller tests the
  input again.**
- **A function that decides and returns a union with one member per case, and a `switch` over its
  result.** The union still names every case, so the decision is made once.
- **A function extracted from a branch on none of the three grounds** (shared by paths, a clean
  seam, a value per path), which the rule allows and never requires.
- **A member whose whole answer is nothing returning `null` from its own `case`**, where the `null`
  means one thing for every member that returns it and no member's own work sits behind a test of
  it.
- **A caller that does not read an outcome its next step does not depend on**: a best-effort
  cleanup, an idempotent write, a log line, or a `void` on a promise deliberately not awaited.
- **A fallback that supplies a default, a display fallback at its consumer, one value by a second
  route or a rougher parse after a failed one.**

## A Finding Names the Count and the Form

A finding names the count and the form, and the rows below name more:

- **Every finding**: the count that drops (which bindings, passes, transforms, combinations or
  stand-ins go away) and the rewritten form as a code snippet
- **The surrounding-layer row**: which layer changes and what the diff's own change looks like on
  the reshaped layer
- **The branch, case stand-in and branch function rows**: the test that first knew the case, the
  value that carried it, the later test that read it back, and the branch structure that replaces
  them, written out

The branch structure a stand-in finding writes out is a rewrite, never a patch: it forks at the test
that produced the empty value, moves the work behind the later test into the branches, nests each
further fact in the branch it matters to and deletes the later test.

```text
Disallowed: a sense that the code is long, with no form and no count.
  "[🟠 fix] `visibleNames` feels like it does more than it needs to."

Correct: the count and the form.
  "[🟠 fix] `visibleNames` filters, then maps, then binds a result that only feeds the return: two
   bindings and one pass. `users.flatMap(user => (user.active ? [user.name] : []))` reaches the
   same array in one pass with no binding."

Correct: a surrounding-layer finding names the layer and what the change becomes on it.
  "[🟠 fix] The diff adds a `legacy` flag at the top of `renderRow` beside the general path, and
   threads it through `renderCell`, which never reads it. Reshaping `renderRow` to take the cell
   renderer as its one varying input removes the flag, the threading and the branch; the diff's
   change becomes one different renderer passed in."

Disallowed: a stand-in finding names the later test alone, so the fix patches that test.
  "[🟠 fix] `orderRow` should test `order.shippedAt` rather than `shippedLabel`."

Correct: a stand-in finding names the test that knew the case, the value that carried it, the
later test that read it back, and the branches that replace them.
  "[🟠 fix] `orderRow` tests `order.shippedAt` to set `shippedLabel` to `null` for an unshipped
   order, and the later `if (shippedLabel === null)` reads the case back. Forking once on
   `order.shippedAt` deletes `shippedLabel` and the later test:
   `if (order.shippedAt === null) { return pendingRow(order); }
    return shippedRow(order, formatDate(order.shippedAt));`"
```

## The Table Is Built Before Any Row Is Ruled On

The table has one row per function the diff adds or changes and per row above, recording what the
function does and the verdict, which names the more direct form where one exists:

```text
| Function     | Row                   | What it does                       | Verdict                    |
| ------------ | --------------------- | ---------------------------------- | -------------------------- |
| visibleNames | Passes                | Filters, then maps, over one array | One `flatMap`              |
| visibleNames | Bindings              | Binds the filtered array once      | Gone with the single pass  |
| renderRow    | The surrounding layer | A `legacy` flag branches the top   | Reshape; take the renderer |
| parseConfig  | Branch tree           | Two facts tested at one level      | Not applicable             |
```

The rows whose verdict is neither `Correct` nor "not applicable" reach the review. Where every row
is one of those two, the body's closing table carries one row, `Simplicity ✅`, with the count of
functions read.

## Rating

How a finding's authority decides whether it counts toward the review's verdict is
`.rule-library/workflow/code-review.md`, which also defines the proposal item. This lens rates
nothing as a proposal and emits no proposal item.

| The finding                                                                                         | What the lens does with it                                                                                                                                                                                          |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The diff itself made the code less direct, or added onto a layer that should have been reshaped     | `fix`                                                                                                                                                                                                               |
| Surrounding code the diff only builds on and did not worsen, which a more direct form would improve | Not raised as a finding: reported to the session that launched the lens as a proposal candidate, with what a more direct form would change and how far it reaches, for the developer to decide whether it is posted |
