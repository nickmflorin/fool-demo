---
description:
  'Whenever a module is created, reshaped or drawn, in any language, the codebase-design skill is
  read and its four tests applied: the deletion test, an interface smaller than what it hides, a
  seam only where two adapters vary, and dependencies passed in rather than created'
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['architecture.modules', 'simplicity.indirection']
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/code-organization/module-depth.md -->

# Module Depth

Whenever work creates, reshapes or draws a module, read `.claude/skills/codebase-design/SKILL.md`
and apply its four tests to every module the work adds or reshapes. That covers creating a source
file, splitting or merging one, changing what a file, a folder or a package exports, and drawing or
revising a file tree, in a design document or in conversation. A module, in the skill's sense, is
anything with an interface: a function, a file, a folder or a package.

- **The tests bind every language that imports and exports code**: TypeScript and JavaScript,
  Python, Go, Rust, C and C++, C#, shell, and any language a workspace adds. The examples below are
  TypeScript, and each test reads the same in the others.
- **Test files are out of scope**, in each language's convention: a `.test` or `.spec` file, a
  `tests/` or `test/` folder, a Go `_test.go` file, and a Python `test_` or `_test` file.

The four tests are:

1. **The deletion test**: deleting the module makes complexity reappear across its callers. A module
   whose deletion makes nothing reappear, such as a function that only forwards its arguments, an
   `index` file re-exporting every file in its folder, or a Python `__init__.py` star-importing its
   whole package, is not added.
2. **Depth**: the interface is smaller than what it hides. A caller never assembles, in a fixed
   order, a sequence of calls the module could run itself.
3. **Seams**: an injection point exists only where two adapters vary across it, typically the
   production one and a test's. A seam with one adapter is not added.
4. **Dependencies are passed in**: a module takes the checkout root, the clock, the process runner
   or the client it needs as a parameter, and never resolves one when it is imported.

```typescript
// Disallowed: every caller repeats the order the module could hide, and a step added later reaches
// each caller.
const hidden = hideUnstagedChanges(checkoutRoot);
try {
  runChecks(stagedFiles(checkoutRoot));
} finally {
  restoreHiddenChanges(checkoutRoot, hidden);
}

// Correct: the order sits behind one function, and the caller states only what runs inside it.
withHiddenChanges(checkoutRoot, () => runChecks(stagedFiles(checkoutRoot)));
```

```typescript
// Disallowed: the root is resolved when the module loads, so a test cannot point it at a fixture.
const checkoutRoot = workTreeRootOf(process.cwd());
export const readLedger = (): Ledger => parseLedger(join(checkoutRoot, LedgerPath));

// Correct: the caller passes the root, so a test hands the function a fixture checkout.
export const readLedger = (checkoutRoot: string): Ledger =>
  parseLedger(join(checkoutRoot, LedgerPath));
```

## Where the Skill Yields to a Committed Rule

- **Tests**: the skill's "replace, don't layer" does not apply. Where a spec file goes and what it
  covers is `docs/wiki/practices/code-quality/testing/spec-structure.md` and
  `docs/wiki/practices/code-quality/testing/spec-placement.md`, and a spec is never deleted for
  being a shallow module's.
- **Vocabulary**: in every other rule, a module is a folder, per
  `docs/wiki/practices/code-quality/code-organization/modularization.md`, and `service` is a
  workspace sub-type, per `docs/wiki/practices/monorepo/structure/taxonomy.md`. A finding or a
  document written under this rule says "folder" for the first sense where the two could be
  confused.
- **An `index` barrel that re-exports a chosen subset** is its folder's interface and passes the
  deletion test, and a package's `exports` map points at one, per
  `docs/wiki/practices/monorepo/structure/explicit-exports.md`.
- **An `index` barrel over one subject split by source** passes too, though it re-exports every file
  in its folder. Where a folder holds one subject's declarations in one file per workspace or
  package they came from, the barrel hides which file declares a name, and deleting it makes every
  reader learn that. A barrel over files on unrelated subjects still fails.
- **An `index` that re-exports its submodules' indexes** passes where the submodules are one
  subject, though it lists every submodule: each submodule's index chose its subset, and the parent
  is the module's one interface, whether it re-exports a submodule's index by wildcard or names a
  subset of it, per `docs/wiki/practices/code-quality/code-organization/submodule-exports.md`. A
  barrel over submodules on unrelated subjects still fails.
