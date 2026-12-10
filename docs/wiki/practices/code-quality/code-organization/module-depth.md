<!-- Rule-sync: e4bc00363e51 -->

# Module Depth

Whenever a module is created, reshaped or drawn, in any language, the `codebase-design` skill is
read and its four tests are applied to every module the work adds or reshapes: the deletion test, an
interface smaller than what it hides, a seam only where two adapters vary, and dependencies passed
in rather than created.

## Content

A codebase grows one file at a time, and each new file is the cheapest moment to ask whether it
should exist and what it should expose. Once callers depend on a shallow module, removing it is a
change to every caller, so the question is asked when the file is created, split or merged, when
what it exports changes, and when a file tree is drawn, whether in a design document or in
conversation.

The tests bind every language that imports and exports code: TypeScript and JavaScript, Python, Go,
Rust, C and C++, C#, shell, and any language a workspace adds. A pass-through is a pass-through in
each of them, whether it is an `index` file re-exporting its folder, a Python `__init__.py`
star-importing its package, or a Rust `pub use` of a whole module. Test files are out of scope in
each language's convention, since the testing rules decide where a spec goes and what it covers.

The skill at `.claude/skills/codebase-design/` carries the vocabulary: a **module** is anything with
an interface, its **interface** is everything a caller must know to use it, and its **depth** is how
much behavior a caller reaches per unit of interface learned. A deep module gives its callers
leverage, because one implementation serves every call site, and gives its maintainers locality,
because a change lands in one place.

### What Belongs Here

This page sets the four tests a new module passes before it is created or drawn, and where the
skill's own advice yields to a committed rule.

### What Does Not

Three neighboring subjects have pages of their own:

- **Which folder a file sits in, and what a module folder holds**:
  [Modularization](./modularization.md)
- **What a package publishes in its `exports` map**:
  [Explicit Exports](../../monorepo/structure/explicit-exports.md)
- **How a review finds a shallow module after the fact**: the `codebase-design` review lens in
  `.rule-library/review-focus/`

## The Four Tests

Each test catches a different way a module fails to earn its place. Four tests apply:

1. **The deletion test**: deleting the module makes complexity reappear across its callers
2. **Depth**: the interface is smaller than what the module hides
3. **Seams**: an injection point exists only where two adapters vary across it
4. **Dependencies passed in**: the module takes what it needs as a parameter instead of resolving it

### The Deletion Test

Imagine the module deleted. If complexity reappears across its callers, it was earning its keep; if
nothing reappears, it was a pass-through, and every caller paid the cost of learning its name for no
behavior in return. A function that only forwards its arguments fails, and so does an `index` file
re-exporting every file in its folder, which gives each function a second import path and hides
nothing. The one barrel over a whole folder that hides something is one whose folder splits a single
subject by source, covered under the third position below.

### Depth

A module is deep when its interface is small next to what it hides. The sign of a shallow one is a
caller assembling a fixed sequence of its calls, because every caller then repeats the order, and a
step added later reaches each of them:

```typescript
// Disallowed: every caller repeats the order the module could hide.
const hidden = hideUnstagedChanges(checkoutRoot);
try {
  runChecks(stagedFiles(checkoutRoot));
} finally {
  restoreHiddenChanges(checkoutRoot, hidden);
}

// Correct: the order sits behind one function, and the caller states only what runs inside it.
withHiddenChanges(checkoutRoot, () => runChecks(stagedFiles(checkoutRoot)));
```

### Seams

A seam is a place where behavior can change without editing that place: an interface a caller
injects, a port an adapter fills. One adapter makes the seam hypothetical, and the indirection costs
every reader a hop to find the only implementation. Two adapters, usually the production one and a
test's, make it real.

### Dependencies Passed In

A module that resolves its own checkout root, clock or client when it is imported cannot be pointed
at a fixture, so its tests either reach the real thing or replace the module wholesale. Taking the
dependency as a parameter keeps the interface the test surface:

```typescript
// Disallowed: the root is resolved when the module loads, so a test cannot point it at a fixture.
const checkoutRoot = workTreeRootOf(process.cwd());
export const readLedger = (): Ledger => parseLedger(join(checkoutRoot, LedgerPath));

// Correct: the caller passes the root, so a test hands the function a fixture checkout.
export const readLedger = (checkoutRoot: string): Ledger =>
  parseLedger(join(checkoutRoot, LedgerPath));
```

## Where the Skill Yields to a Committed Rule

The skill is vendored, so its text is kept close to its upstream, and three of its positions meet a
committed rule that wins:

1. **Tests**: the skill deletes a shallow module's tests once its deeper replacement is tested
   through its interface. [Spec Structure](../testing/spec-structure.md) gives each function of a
   utility module a spec file of its own, and that rule governs: a spec is never deleted for being a
   shallow module's.
2. **Vocabulary**: [Modularization](./modularization.md) uses "module" for a folder, and the
   [taxonomy](../../monorepo/structure/taxonomy.md) makes `service` a workspace sub-type. A finding
   or a document says "folder" for the first sense wherever the two could be confused.
3. **Barrels**: an `index` file re-exporting a chosen subset of its folder is that folder's
   interface and passes the deletion test, and a package's `exports` map points at one, per
   [Explicit Exports](../../monorepo/structure/explicit-exports.md). An `index` file over one
   subject split by source passes as well, though it re-exports every file in its folder: where a
   folder holds one subject's declarations in one file per workspace or package they came from, the
   barrel hides which file declares a name, and deleting it makes every reader learn that. A barrel
   over files on unrelated subjects still fails. An `index` file that re-exports its submodules'
   indexes passes too where the submodules are one subject, though it lists every submodule: each
   submodule's index chose its subset, and deleting the parent makes every consumer learn which
   submodule holds a name. The parent is the module's one interface whether it re-exports a
   submodule's index by wildcard or names a subset of it, per
   [Submodule Exports](./submodule-exports.md). A barrel over submodules on unrelated subjects still
   fails.

## What the Rule Costs

The rule declares no `paths`, so it loads at session start and stays in every turn, beside
`CLAUDE.md`. A rule scoped to source files would reach a turn that writes one, and miss the turn
where most structure is decided: a conversation that draws a file tree, or a plan that has not yet
reached a design document. That reach is paid for in every turn, including one that touches no code,
and `yarn context-budget:report` prints the always-on tier it adds to.

The skill itself stays out of the always-on tier. The rule carries the four tests in enough form to
apply, and the skill's glossary and its deepening and design-it-twice procedures load only when a
session invokes it.
