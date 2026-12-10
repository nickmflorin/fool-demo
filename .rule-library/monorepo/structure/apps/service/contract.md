---
description:
  'A service extends the node tsconfig base, roots its sources at src/, emits to dist/ through
  build, and is started by start rather than served by a bundler'
paths:
  - '<service-workspace>/**'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'tool'
    by: ['workspaces:check']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['build.workspace']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/apps/service/contract.md -->

# Services

<!-- illustrative-names: @larder/booking @larder/scheduling-contract -->

A **service** is a deployed backend (an api, a worker or an agent) that serves or works for other
units rather than being seen by a person. It is an app, so nothing imports it, and
`docs/wiki/practices/monorepo/structure/apps/contract.md` carries what being an app settles.

What a service changes about the shape every workspace carries:

| Surface      | A service declares                                                       |
| ------------ | ------------------------------------------------------------------------ |
| tsconfig     | `@tooling/tsconfig/tsconfig.node.json`, and a separate emit config       |
| Sources root | `src/`, with no framework claiming another name                          |
| Producing    | `build`, emitting to `dist/`, and `start`, running what `build` produced |
| `exports`    | None. Nothing imports an app, so it publishes no subpath                 |
| Deployment   | A container image, built from the workspace's own `Dockerfile`           |

- **A service extends `@tooling/tsconfig/tsconfig.node.json` and keeps a separate emit config.**
- **A service roots its sources at `src/`, with no framework claiming another name.**
- **A service declares `build`, emitting to `dist/`, and `start`, running what `build` produced.**
- **A service declares no `exports`, because nothing imports an app.**
- **A service is deployed as a container image built from the workspace's own `Dockerfile`.**

## The Emit Is the Deployable

- **`build` emits to `dist/` and `start` runs that output**, so the thing deployed is the emit
  rather than the sources.
- **A service's `tsconfig.json` extends the node base and never emits, and its `tsconfig.build.json`
  emits**, so its specs and runner config stay inside the compile surface and out of `dist/`.
  `docs/wiki/practices/monorepo/structure/typescript.md` sets that split for every workspace.

```json
// Correct: build emits through the emit config, and start runs what build emitted.
{
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "start": "node dist/main.js"
  }
}
```

```json
// Disallowed: start runs the sources through a loader, so what runs is not what the image deploys.
{
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "start": "tsx src/main.ts"
  }
}
```

## A Service Is Never Imported

- **A service that wants to share a type or a client splits that surface into a package both it and
  the consumer depend on.**
- **No package depends on a service.** A package depending on the service is the edge
  `docs/wiki/practices/monorepo/structure/apps/contract.md` refuses.

```json
// Correct: the contract is a package, and the service depends on it like anything else.
{
  "name": "scheduling-api",
  "dependencies": { "@larder/scheduling-contract": "workspace:*" }
}
```

```json
// Disallowed: a package depends on the service for its types, so the edge points at an app.
{
  "name": "@larder/booking",
  "dependencies": { "scheduling-api": "workspace:*" }
}
```
