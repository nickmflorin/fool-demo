<!-- Rule-sync: 4aedc32985d1 -->

# Services

<!-- illustrative-names: @larder/booking @larder/scheduling-contract -->

This page argues what a service declares that other workspaces do not, and why each of those follows
from the one fact that a service is compiled ahead of being run. This page's rule does not reach a
test file: a `*.test.*` or `*.spec.*` file is outside it.

A **service** is a deployed backend (an api, a worker or an agent) that serves or works for other
units rather than being seen by a person. What it shares with every app is [apps/](../index.md).

## What a Service Declares

A service changes five surfaces of the shape every workspace carries:

| Surface      | A service declares                                                       |
| ------------ | ------------------------------------------------------------------------ |
| tsconfig     | `@tooling/tsconfig/tsconfig.node.json`, and a separate emit config       |
| Sources root | `src/`, with no framework claiming another name                          |
| Producing    | `build`, emitting to `dist/`, and `start`, running what `build` produced |
| `exports`    | None. Nothing imports an app, so it publishes no subpath                 |
| Deployment   | A container image, built from the workspace's own `Dockerfile`           |

## The Emit Is the Deployable

A service compiles ahead of running: `build` emits to `dist/` and `start` runs that output, so the
thing deployed is the emit rather than the sources.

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

Compiling ahead of running is the whole difference from a frontend, whose bundler serves it, and it
is what decides the tsconfig base. The node base declares `module` and `moduleResolution` as
`nodenext` and leaves the emit to a separate config, which is exactly the arrangement a service
needs; the react-app base serves code a bundler emits, where tsc is only checking.

```json
// Correct: the node base resolves modules as Node does, and leaves the emit to tsconfig.build.json.
{
  "extends": "@tooling/tsconfig/tsconfig.node.json",
  "include": ["src/**/*", "tests/**/*", "vitest.config.mts"]
}
```

```json
// Disallowed: the react-app base resolves modules as a bundler does, and no bundler runs a service.
{
  "extends": "@tooling/tsconfig/tsconfig.react-app.json",
  "include": ["src/**/*", "tests/**/*", "vitest.config.mts"]
}
```

Compiling ahead of running also makes a service the common case for splitting the compile surface
from the emit surface. Its specs and its runner config have to be inside the compile surface for the
type-aware linter to reach them, and must not reach `dist/`, so `tsconfig.build.json` narrows what
is emitted, on the terms [Workspace TypeScript Configuration](../../typescript.md) sets for every
workspace.

## A Service Is Never Imported

An app publishes no surface. A service that finds itself wanting to share a type or a client splits
that surface into a package both it and the consumer depend on, and the edge never points at the
service. Take a service that has moved its contract into a package:

```json
// services/scheduling-api/package.json — invented, declared here for the example.
{
  "name": "scheduling-api",
  "workspace": { "subtype": "service", "type": "app" },
  "dependencies": { "@larder/scheduling-contract": "workspace:*" }
}
```

A package that needs the service's types depends on the contract package, never on the service,
because a package depending on the service is the edge [The App Contract](../contract.md) refuses:

```json
// Correct: the package depends on the contract, which the service depends on too.
{
  "name": "@larder/booking",
  "dependencies": { "@larder/scheduling-contract": "workspace:*" }
}
```

```json
// Disallowed: the package depends on the service for its types, so the edge points at an app.
{
  "name": "@larder/booking",
  "dependencies": { "scheduling-api": "workspace:*" }
}
```

The temptation to depend on the service directly is real, because a service is where the types
already are: the entity, the data transfer object (DTO) and the response shape. Extracting them
feels like ceremony when one consumer needs one of them. What the extraction buys is that the
consumer depends on something built for it, rather than on an app whose internals move whenever its
deployment does.
