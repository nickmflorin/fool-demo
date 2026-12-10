---
description:
  "A new spec goes in the tests/ folder of the unit it covers — a package's root, an app module's
  root, a frontend domain's — even where the module's existing specs are colocated, which move only
  when the developer asks"
paths:
  - '<spec-file>'
select:
  acts: ['design-document']
enforcement:
  - type: 'tool'
    by: ['eslint:larder/tests-in-root']
    covers: 'partial'
  - type: 'review'
    'on': ['tests']
    reviewers: ['claude']
    classifications: ['testing.structure']
  - type: 'hold'
    'on': 'create'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/testing/spec-placement.md -->

# Spec Placement

## A New Spec Goes in a `tests/` Folder

The folder is always named `tests`, never `__tests__`. The workspace decides which `tests/` folder
is the spec's:

- **A package's suite is the one `tests/` beside `src/`**, whatever modules the package holds. It
  mirrors `src/` as closely as it can, so a reader goes from a module to its spec by swapping the
  first path segment. A module under a package's `src/` carries no `tests/` of its own, and
  `larder/tests-in-root` reports a spec under the `src/` of any package-type workspace in
  `packages/`, `ui/` or `tooling/`. `docs/wiki/practices/monorepo/structure/layout.md` places it.
- **An app's suite is the outermost module's `tests/`**: flat where there are a couple of specs, and
  in a sub-folder named for the source folder they cover where there are many. What a module is, how
  to recognize one carrying no index file, and the nesting rule are
  `docs/wiki/practices/code-quality/code-organization/modularization.md`.
- **In the api, that module is the domain folder under `src/`**: `src/room/`, never
  `src/room/services/`. The domain's whole suite is `src/<domain>/tests/`, flat for a couple of
  specs and subdivided by the source folder's name for many, and a spec for a sub-folder of a domain
  goes to the domain root's `tests/`. `larder/tests-in-root` covers package-type workspaces only, so
  it does not report this case.
- **In a frontend, that module is the feature domain**: the domain's whole suite is
  `features/<domain>/tests/`, beside `components/` rather than inside it. In a UI package the
  package rule above already placed the suite, so the same specs sit at the package root as
  `tests/features/<domain>/`. `docs/wiki/practices/monorepo/structure/ui-workspaces/features.md`
  states both.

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

Where the unit has no `tests/` folder yet, the spec creates one: a new module, feature or package
declares it with its first spec, never by placing that spec beside its subject and moving it later.

## A Directory Selects the Suite, Never a Filename Pattern

The runner and the coverage report each name a directory. The emit config of a package names `src/`
alone (`docs/wiki/practices/monorepo/structure/layout.md`), and
`docs/wiki/practices/monorepo/structure/testing.md` holds the coverage settings.

```text
Correct: the runner and the coverage report each name a directory.
  include: ['tests/**/*.test.ts']
  coverage.include: ['src/**/*.ts']

Disallowed: the same two sets, selected by filename, where each config repeats the other's pattern.
  include: ['src/**/*.test.ts']
  coverage.include: ['src/**/*.ts'], coverage.exclude: ['src/**/*.test.ts']
```

## A Colocated Module Takes Its New Specs in a `tests/` Folder

<!-- transitional: colocated-specs
     refresh: a module's suite moves out of the source folders holding it into a tests/ folder
     expires: no yarn workspace holds a spec outside a tests directory
     then: delete this region with the heading above it, since nothing but the exception is stated
       under that heading, and delete the colocated-specs condition from
       tooling/docs/src/wiki/validation/transitional-regions/conditions.mts -->

> **Transitional.** Some modules still keep every spec beside the file it covers, laid out before
> this rule.

- An app's module whose suite is already colocated takes each new spec in its `tests/` folder, which
  the first new spec creates, and leaves the specs already beside their subjects where they are.
  Adding a spec never moves an existing one, so the module holds its suite in two places until its
  colocated specs move.
- The colocated specs move when the developer asks for it: all of them move to the module's `tests/`
  folder in that change, laid out as the first section places them.
- A package is stricter for a spec that is modified rather than added. A package still holding specs
  under `src/` grandfathers `larder/tests-in-root`, so the specs already there report as warnings
  until the dedicated change moves them, and a spec added or modified there goes to the package-root
  `tests/` folder regardless.

<!-- /transitional -->

## Placement Decides Nothing About the Spec Itself

A spec is named, divided and linted the same way wherever it sits. The ESLint configuration scopes
every test-file rule by filename rather than by directory
(`tooling/eslint/src/support/rules/test-files.mjs`), and the one-spec-per-unit boundary and the
naming that goes with it are `docs/wiki/practices/code-quality/testing/spec-structure.md`.
