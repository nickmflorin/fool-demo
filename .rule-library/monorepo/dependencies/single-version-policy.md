---
description:
  'Shared external dependencies are declared once in the Yarn catalog and referenced as catalog:;
  internal packages use workspace:*'
paths:
  - '**/package.json'
  - '**/.yarnrc.yml'
  - '**/yarn.config.cjs'
select:
  acts: ['design-document']
enforcement:
  - type: 'tool'
    by: ['constraints']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['build.versions']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/dependencies/single-version-policy.md -->

# Single Version Policy

<!-- illustrative-paths: packages/cms -->

- **An external dependency used by two or more workspaces is declared once, in the `catalog:`
  section of `.yarnrc.yml`, and referenced from every `package.json` as `catalog:`.**
- **Never repeat a version string in a workspace `package.json` for a shared dependency, and never
  upgrade one workspace's copy in isolation: change the catalog entry.**
- **Internal packages are referenced as `workspace:*`, never by version.**
- **A `package.json` that declares `typescript` outside `peerDependencies` also declares
  `@typescript/native` as `catalog:`, and a missing declaration goes in the same dependency block.**

  ```json
  // Correct, in a workspace's package.json: both compiler aliases are declared in one block.
  { "devDependencies": { "@typescript/native": "catalog:", "typescript": "catalog:" } }

  // Disallowed: `typescript` is declared without `@typescript/native`.
  { "devDependencies": { "typescript": "catalog:" } }
  ```

- **A group of packages that must stay pinned together on a version other than the default lives in
  a named catalog, referenced as `catalog:<name>`, rather than as scattered literal versions.**

```json
// Correct, in a workspace's package.json: the shared dependency is a catalog reference.
{ "dependencies": { "react": "catalog:" } }

// Disallowed: the version is repeated here, so this workspace can drift from the catalog.
{ "dependencies": { "react": "^19.2.7" } }
```

## Enforcement and Exceptions

- `yarn constraints` reports every `package.json` dependency block that breaks the policy, and
  `yarn constraints --fix` rewrites the violations it reports.
- **Adding an exception means editing `yarn.config.cjs`, and never without saying why in the same
  change.** The documented exceptions are recorded there, principally the Themekit auth theme.
- **A JavaScript tool the root already installs is reached by its root binary's path and never
  declared a second time.** Packages outside the yarn workspace toolchain (`packages/cms`, the
  Python and Go packages) carry their own lockfiles and are not policed by `yarn constraints`. The
  form for Prettier is `docs/wiki/practices/monorepo/structure/scripts.md`.
- **Treat a bump that fails the age gate as the gate working, and wait rather than pinning the fresh
  version.** Yarn quarantines versions younger than `npmMinimalAgeGate` (default one day). A range
  resolves to the newest version old enough to pass, and a bump nothing old enough satisfies, such
  as an exact pin to a fresh version, fails with a message that names neither the gate nor the wait.
  `npmPreapprovedPackages` and `yarn add --no-time-gate` exist for the cases that cannot wait.

## `yarn up` Rewrites a Catalog Reference

- **Never run `yarn up` against a dependency declared as `catalog:`, because the install then ends
  in `YN0084: Constraint check failed`.**
- **Upgrade a shared dependency by editing its catalog entry in `.yarnrc.yml` and running
  `yarn install`.**

```bash
# Correct: the catalog entry moves, and every consumer moves with it.
#   .yarnrc.yml, catalog: motion: ^13.0.0
yarn install

# Disallowed: every `"motion": "catalog:"` becomes a literal, and the install fails on constraints.
yarn up motion
```
