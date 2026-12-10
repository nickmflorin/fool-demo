---
description:
  'What binds every app whatever its sub-type: it stands alone, nothing imports it, and a surface
  worth importing becomes a package the app depends on'
paths:
  - 'clis/**/package.json'
  - 'services/**/package.json'
  - '<service-workspace>/**'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
  anticipates: ['apps/**/package.json', '<frontend-workspace>/**', 'packages/e2e/**']
enforcement:
  - type: 'tool'
    by: ['constraints']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.boundaries']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/apps/contract.md -->

# The App Contract

<!-- illustrative-names: @larder/scheduling -->

An **app** stands alone (deployed, run or executed on its own) and is **never a dependency** of
another workspace. Which sub-type an app is, and what each settles, is
`docs/wiki/practices/monorepo/structure/taxonomy.md`; this rule states what binds every one of them.

## Nothing Imports an App

- **An app has no `exports` map.**
- **No package depends on an app, and no app does either, a harness included:
  `docs/wiki/practices/monorepo/structure/apps/harness/contract.md`.**

```json
// Correct: the app depends on the package that owns the shared code.
{
  "name": "insights-console",
  "dependencies": { "@larder/scheduling": "workspace:*" }
}
```

```json
// Disallowed: a package depending on an app. There is nothing to resolve, and the edge points the
// wrong way through the graph.
{
  "name": "@larder/scheduling",
  "dependencies": { "insights-console": "workspace:*" }
}
```

## A Surface Worth Importing Becomes a Package

- **Where something inside an app turns out to be worth importing, it moves into a package the app
  depends on.**
- **Never add an edge pointing at the app, and never keep a second copy in the workspace that wanted
  it.**

```text
Correct: the shared half moves down, and both workspaces depend on it.
  packages/scheduling      @larder/scheduling
  apps/insights-console    depends on @larder/scheduling

Disallowed: the app stays the owner, so something now imports a deployable.
  apps/insights-console    exports ./scheduling
```

- **An edge points from the more specific workspace to the more general one, and an app is the most
  specific there is:** `docs/wiki/practices/monorepo/dependencies/dependency-direction.md`.
