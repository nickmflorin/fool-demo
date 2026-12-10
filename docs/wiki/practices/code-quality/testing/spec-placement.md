<!-- Rule-sync: 8b43cdbd335d -->

# Spec Placement

This page argues why a unit's suite sits in a `tests/` folder of its own rather than beside the
files it covers, and why a module that already interleaves the two still takes each new spec in the
folder.

## Content

Placement is settled by one question (which unit owns the spec), and the answer is the package, the
outermost module, or the feature domain, depending on the workspace. The rest of the page is the
case for the folder, which rests on what a directory name can select that a filename pattern cannot.

### What Belongs Here

This page sets where a spec file sits relative to the source it covers: which `tests/` folder is the
unit's, why the suite separates from the source at all, and what a module does when its suite is
already interleaved.

### What Does Not

Three neighboring subjects have pages of their own:

- **What the spec files are named and how they divide**: [Spec Structure](./spec-structure.md)
- **Which runner a workspace declares and how its config is written**:
  [Workspace Test Configuration](../../monorepo/structure/testing.md)
- **When the suites may be run**: [Verification Commands](../../workflow/verification-commands.md)

## Which `tests/` Folder a Spec Belongs To

The folder is always named `tests`, never `__tests__`, and the workspace decides which one is the
spec's:

- **A package's suite is the one `tests/` beside `src/`**, whatever modules the package holds. It
  mirrors `src/`, so the spec for `src/slots/overlap.ts` is `tests/slots/overlap.test.ts` and a
  reader crosses between a module and its spec by swapping the first path segment.
  [Workspace Contents](../../monorepo/structure/layout.md) places it and argues the `src/` boundary
  it sits beside. `larder/tests-in-root` enforces the placement: it reports a spec under the `src/`
  of any package-type workspace in `packages/`, `ui/` or `tooling/`, and skips an app workspace that
  sits under `packages/`.
- **An app's suite is the outermost module's `tests/`**, flat where there are a couple of specs and
  in a sub-folder named for the source folder they cover where there are many.
  [Modularization](../code-organization/modularization.md) defines the module, including the ones
  that carry no index file, and owns the nesting rule.
- **In the api, the outermost module is the domain folder under `src/`**, `src/room/` and never
  `src/room/services/`, so the domain's whole suite is `src/<domain>/tests/`: flat for a couple of
  specs and subdivided by the source folder's name for many. A spec for a sub-folder of a domain
  goes to the domain root's `tests/`, because a `tests/` inside the sub-folder would be the nested
  suite the nesting rule disallows. `larder/tests-in-root` covers package-type workspaces only, so
  nothing reports this case today.
- **In a frontend, the outermost module is the feature domain**, so the domain's whole suite is
  `features/<domain>/tests/`, at the domain's root rather than inside `components/`. A UI package is
  covered by the package rule instead, and the same specs sit at the package root as
  `tests/features/<domain>/`. [Feature Anatomy](../../monorepo/structure/ui-workspaces/features.md)
  states both halves.

```text
packages/scheduling/
├── src/
│   └── slots/
│       └── overlap.ts
└── tests/                        # the package's whole suite, mirroring src/
    └── slots/
        └── overlap.test.ts
```

```text
app/features/sessions/
├── components/
│   └── cards/
│       └── SessionCard.tsx
├── hooks/
├── util.ts
└── tests/                        # the domain's whole suite, beside components/
    ├── SessionCard.test.tsx
    └── util.test.ts
```

The two shapes differ in depth because their owners differ, not because one is a relaxation of the
other. A package's `tests/` mirrors a source tree a compiler already walks path for path; a feature
domain's is flat until the number of specs earns a sub-folder, since the one-spec-per-unit naming in
[Spec Structure](./spec-structure.md) makes the file name enough to identify the unit and a
directory echo would add nothing.

Where the unit has no `tests/` folder yet, the spec creates one. Placing the first spec beside its
subject and moving it once the second arrives costs the same edit twice.

## Why the Folder Rather Than the File Beside It

Every argument for the folder is about what a name selects. Selecting by name matters more than a
preference about reading order, because a directory is something a listing, a glob, an emit config
and a coverage config can all name, and a filename convention is something each of them has to
restate. Four arguments follow from it:

1. **A Directory Listing Is the Module's Production Surface**: one listing is what the module ships,
   and the other is what its suite covers
2. **A Directory Selects the Suite, So No Glob Has to Name a Spec**: the runner and the coverage
   report each name a directory, and neither restates the other's filename pattern
3. **The Emit Surface Names `src/` Alone**: the compile config keeps every spec out of `dist/`
   without an exclusion
4. **Test-Only Scaffolding Gets a Home With a Boundary**: a fixture, a factory or a setup file is
   marked as the suite's by the folder it sits in

### A Directory Listing Is the Module's Production Surface

A folder read to answer "what does this module own" should list the things it ships. Interleaved,
the answer doubles in length and half of it is the wrong answer:

```text
Disallowed: every listing of the module is half suite, and the shipped surface has to be read out
of it.
  slots/overlap.ts
  slots/overlap.test.ts
  slots/merge.ts
  slots/merge.test.ts
  slots/fixtures.ts

Correct: one listing is the surface, and the other is the coverage.
  src/slots/overlap.ts
  src/slots/merge.ts
  tests/slots/overlap.test.ts
  tests/slots/merge.test.ts
  tests/slots/fixtures.ts
```

The listing of `tests/` is worth as much as the listing of `src/`. A `tests/` folder read against
its `src/` mirror shows what is covered and what is not by comparing two short listings, and a
module with a spec nobody wrote is conspicuous rather than invisible. Under colocation, where each
spec sits beside the file it covers, the same question is a search.

### A Directory Selects the Suite, So No Glob Has to Name a Spec

The runner takes the suite as a path, and the coverage report takes the sources as a path. Neither
config mentions the other's files:

```typescript
// Correct: two directories, each named once, and neither config knows the other's naming.
export default defineConfig({
  test: {
    coverage: { include: ['src/**/*.ts'] },
    include: ['tests/**/*.test.ts'],
  },
});
```

```typescript
// Disallowed: one directory holds both, so every selection is a filename pattern and the source
// glob carries the negation of the suite glob. A spec named `overlap.spec.ts` is then counted as a
// source file and never run.
export default defineConfig({
  test: {
    coverage: { exclude: ['src/**/*.test.ts'], include: ['src/**/*.ts'] },
    include: ['src/**/*.test.ts'],
  },
});
```

The failure mode is the one the disallowed config names: the two patterns are maintained by hand in
two configs, and a spec whose name matches neither is silently classified as source. Naming the
source root in `coverage.include` also counts every module, so one with no spec reports zero
coverage rather than being absent, and the suite's own files never enter the denominator. The
settings every workspace's config carries, a set `coverage.include` among them, are
[Workspace Test Configuration](../../monorepo/structure/testing.md).

### The Emit Surface Names `src/` Alone

A package emits from a config that includes `src/` and nothing else, which is what keeps a spec, a
fixture and a runner config out of `dist/` with no exclusion written anywhere. That boundary is
drawn by the directory, so a colocated suite cannot have it: its files share every directory with
the sources, and the emit config's only remaining lever is a filename pattern that excludes the
specs. [Workspace Contents](../../monorepo/structure/layout.md) carries the compile and emit split.

### Test-Only Scaffolding Gets a Home With a Boundary

A fixture module, a factory and a setup file belong to the suite rather than to the product, and the
folder is what says so. Beside the source they are indistinguishable from it: a reader cannot tell
whether `fixtures.ts` is something the package ships, and neither can any config that selects by
name, since nothing in the name marks it as test-only.

## Placement Decides Nothing About the Spec Itself

What separating the suite from its source does **not** buy is lint behavior. The ESLint
configuration scopes every test-file rule by filename rather than by directory
(`tooling/eslint/src/support/rules/test-files.mjs`), deliberately, so that a spec is linted by the
rules of the runner it actually uses wherever it sits. A spec moved into a `tests/` folder changes
its path and nothing else about how it is written or checked.

## A Colocated Module Takes Its New Specs in a `tests/` Folder

<!-- transitional: colocated-specs
     refresh: a module's suite moves out of the source folders holding it into a tests/ folder
     expires: no yarn workspace holds a spec outside a tests directory
     then: delete this region with the heading above it, since nothing but the exception is stated
       under that heading, and delete the colocated-specs condition from
       tooling/docs/src/wiki/validation/transitional-regions/conditions.mts -->

> **Transitional.** Some modules still keep every spec beside the file it covers, laid out before
> this rule.

An app's module whose suite is already interleaved takes each new spec in its `tests/` folder, which
the first new spec creates, and leaves the specs already beside their subjects where they are. Two
things follow, and they are the whole of the exception:

- A new spec never joins the colocated specs. Each one that did would be one more file a later move
  has to carry, so the interleaving would grow for as long as the module is worked on.
- Adding a spec never moves an existing one. A move made on the way past fills the change's diff
  with renames that have nothing to do with it, and a reviewer reading for the change has to step
  over every one.

The cost is a module that holds its suite in two places until its colocated specs move, so no single
listing is the whole suite in the meantime. That is accepted because it is bounded: the colocated
half only shrinks, and keeping new specs out of it is enough to stop the layout spreading.

The colocated specs move when the developer asks for it. All of the module's colocated specs then
move to its `tests/` folder in that change, laid out as the first section places them, so the
renames sit in a change a reviewer expects them in rather than in one about something else.

A package is stricter for a spec that is modified rather than added. A package that still holds
specs under `src/` grandfathers `larder/tests-in-root`, so the specs already there report as
warnings until the dedicated change moves them, and a spec added or modified there goes to the
package-root `tests/` folder regardless of what sits beside it.

<!-- /transitional -->
