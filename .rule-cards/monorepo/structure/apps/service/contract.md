<!-- Generated from .rule-library/monorepo/structure/apps/service/contract.md by `yarn rules:build` — edit the library file, never this one. Rule body: 4aedc32985d1 -->

# Services

A **service** is a deployed backend (an api, a worker or an agent) that serves or works for other
units rather than being seen by a person. It is an app, so nothing imports it, and
`docs/wiki/practices/monorepo/structure/apps/contract.md` carries what being an app settles.

What a service changes about the shape every workspace carries:

- **A service extends `@tooling/tsconfig/tsconfig.node.json` and keeps a separate emit config.**
- **A service roots its sources at `src/`, with no framework claiming another name.**
- **A service declares `build`, emitting to `dist/`, and `start`, running what `build` produced.**
- **A service declares no `exports`, because nothing imports an app.**
- **A service is deployed as a container image built from the workspace's own `Dockerfile`.**

## The Emit Is the Deployable
- **`build` emits to `dist/` and `start` runs that output**, so the thing deployed is the emit rather than the sources.
- **A service's `tsconfig.json` extends the node base and never emits, and its `tsconfig.build.json` emits**, so its specs and runner config stay inside the compile surface and out of `dist/`.

## A Service Is Never Imported
- **A service that wants to share a type or a client splits that surface into a package both it and the consumer depend on.**
- **No package depends on a service.**

Full rule: .rule-library/monorepo/structure/apps/service/contract.md
