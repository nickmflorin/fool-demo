---
description:
  'A pass over each module the diff adds or reshapes, weighing it by the deletion test, its depth,
  its seams, the dependencies it creates, what its package exports and whether each exported name
  carries its subject'
paths:
  - '**/*.<js-ts>'
  - '**/*.sh'
  - '**/package.json'
select:
  anticipates: ['**/*.py', '**/*.rs', '**/*.cpp', '**/*.h']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.modules']
    severity:
      - when: ['**/*']
        min: 'fix'
        max: 'fix'
    grounded-in:
      - 'docs/wiki/practices/code-quality/code-organization/module-depth.md'
      - 'docs/wiki/practices/code-quality/code-organization/modularization.md'
      - 'docs/wiki/practices/monorepo/structure/explicit-exports.md'
      - 'docs/wiki/practices/code-quality/code-organization/name-specificity.md'
---

# Every Module the Diff Adds Is Weighed for Depth

`docs/wiki/practices/code-quality/code-organization/module-depth.md` has an author apply four tests
from the `codebase-design` skill whenever a module is created or reshaped. This lens is the review's
sweep of the same tests over what the diff adds, so a shallow module is caught while it has no
callers to migrate. A module here is anything with an interface: a function, a file, a folder or a
package, in any language that imports and exports code.

## What the Lens Covers

- Every source module the diff adds: a file, an exported function, a folder, an `index` barrel, a
  Python package's `__init__.py`, a Rust `mod.rs` or `lib.rs`, a C or C++ header
- Every existing module whose interface the diff changes: an export added or removed, a file split
  or merged, a parameter added
- Every `exports` map the diff adds or edits

Out of scope:

- Test files, in each language's convention: a `.test` or `.spec` file, a `tests/` or `test/`
  folder, a Go `_test.go` file, a Python `test_` or `_test` file
- Vendored and generated code, such as a third-party SDK's headers or a generated client
- A module the diff edits only inside its body
- Which workspace or folder a file sits in, which is a question of subject rather than depth

## The Table Is Built Before Any Module Is Ruled On

One row per covered module, one column per question below, filled before a finding is written. A
cell holds `✓`, `-` where the question does not apply, or the finding in a few words:

```text
| Module                     | Deletion  | Callers assemble       | Seams        | Creates   | Exports  | Names    |
| -------------------------- | --------- | ---------------------- | ------------ | --------- | -------- | -------- |
| staging/hide.mts           | ✓         | hide, run, restore x3  | -            | ✓         | -        | ✓        |
| staging/index.mts          | Forwards  | -                      | -            | -         | -        | -        |
| ledger/read.mts            | ✓         | ✓                      | ✓            | Root      | -        | `Ids`    |
| package.json               | -         | -                      | -            | -         | "./*"    | -        |
```

The cells holding a finding reach the review. Where every cell is `✓` or `-`, the body's closing
table carries one row, `Codebase design ✅`. A sweep whose table was never built is recorded as not
run.

## The Six Questions

Each question is read against the code, never against the file's name or size:

1. **The deletion test**: would deleting the module make complexity reappear across its callers? A
   function that only forwards its arguments, a wrapper that renames a call, an `index` barrel
   re-exporting every file of its folder, a Python `__init__.py` star-importing its package, and a
   Rust `pub use` of a whole module fail it. A barrel re-exporting a chosen subset passes, since it
   is the folder's interface. So does a barrel over a folder that splits one subject's declarations
   into one file per workspace or package they came from, since deleting it makes every reader learn
   which file declares a name. A barrel over files on unrelated subjects still fails.
2. **Do callers assemble a sequence?** Two or more call sites calling the same functions in the same
   order, or one caller obeying an ordering rule the module could enforce (restore in a `finally`,
   close before reopen), mean the sequence belongs behind one function of the module.
3. **Does each seam have two adapters?** An injected function, an interface or a type parameter with
   one implementation and no test substitute is indirection with nothing varying across it.
4. **Does the module create what it depends on?** A checkout root, a working directory, the clock,
   an environment variable or a client resolved at import time, or constructed in a body where a
   parameter would serve, is a dependency a test cannot replace.
5. **Does the module export what it means to?** The finding is a name published that only the module
   itself uses, in the language's own form: an `exports` key or target carrying a wildcard, or a new
   key publishing an internal file, per
   `docs/wiki/practices/monorepo/structure/explicit-exports.md`; a Python name added to `__all__`,
   or a module with no `__all__` whose helpers carry no leading underscore; a Rust `pub` where
   `pub(crate)` would serve; a Go identifier capitalized for one caller in its own package.
6. **Does each exported name carry its subject?** An importer reads the name in a file about
   something else, so a bare `Ids`, `Pages` or `Config` exported from a module fails per
   `docs/wiki/practices/code-quality/code-organization/name-specificity.md`, and so does a set named
   against its form: a plural frozen object or enum, or a plural type, per
   `docs/wiki/practices/code-quality/style/set-naming.md`.

```text
Correct: the finding names the callers that repeat the sequence, and the function that would hold
it.
  "[🟠 fix] `runChecks` and `runPushChecks` each call `hideUnstagedChanges`, run, then
   `restoreHiddenChanges` in a `finally`. The order belongs behind one `withHiddenChanges(root,
   run)` in the staging module, so a step added to it reaches both callers at once
   (docs/wiki/practices/code-quality/code-organization/module-depth.md, Depth)."

Disallowed: the finding is a size judgment, names no caller, and offers no interface.
  "[🔵 nit] This module feels a bit shallow; consider merging it."
```

## What Not to Raise

- **A module the diff did not add or reshape.** A shallow module already on `main` is inventory for
  its own change.
- **Tests.** The skill's advice to delete a shallow module's tests never becomes a finding: where a
  spec goes and what it covers is `docs/wiki/practices/code-quality/testing/spec-structure.md` and
  `docs/wiki/practices/code-quality/testing/spec-placement.md`.
- **Placement by subject.** Which workspace or folder a file belongs in is
  `docs/wiki/practices/code-quality/code-organization/modularization.md`'s, never this lens's.
- **A split behind an interface file.** A module split to stay under the 500-line ceiling, whose
  pieces sit behind one barrel or entry file, passes: depth is a property of the interface, not of
  the file count.
- **What a checker reports.** A failing check is never a review comment, per
  `docs/wiki/practices/workflow/code-review.md`.

## Rating

Floored and capped at `fix`: a shallow module costs every caller that learns its interface and every
change that reaches through it, and never ships a defect on its own. A module whose shape produces
an actual defect, such as a sequence a caller got wrong, is a correctness finding rated on what it
breaks, and this band does not apply to it.

| Finding                                                            | Rung  |
| ------------------------------------------------------------------ | ----- |
| A module that fails the deletion test                              | `fix` |
| A sequence two or more callers assemble that the module could hold | `fix` |
| A seam with one adapter                                            | `fix` |
| A dependency created at import time or inside a body               | `fix` |
| A wildcard export, or a name published that only the module uses   | `fix` |
| An exported name without its subject, or named against its form    | `fix` |
