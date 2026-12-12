# api

`api` is the Larder pantry HTTP API: a `node:http` service that lists pantry items, restocks and
consumes them, and reports the items running low, answering every request with JSON.

## Sections

This module has no pages beside its index, because each of its subjects fits in a paragraph. The
workspace's primary information follows `## Content`.

## Content

The service lives at `services/api` and is a yarn workspace of the `service` sub-type, an app that
nothing imports. Node runs its `.mts` sources directly, with no build step.

### What Belongs Here

This module describes what the service serves, how its sources are arranged and how it is run.

### What Does Not

Two neighboring subjects have pages of their own:

| Not this                                     | It goes here instead                             |
| -------------------------------------------- | ------------------------------------------------ |
| The pantry model the service holds in memory | [@larder/pantry](../../packages/pantry/index.md) |
| A convention the service's code must follow  | [practices/](../../../../practices/index.md)     |

## Stack

The service runs on Node's own `node:http` module, with no web framework, and is tested with Vitest
and measured with the Istanbul coverage provider. Its runtime dependencies are `@larder/pantry` and
`@larder/units`.

## Commands

The `start` script runs `src/main.mts`, which serves a pantry seeded in memory on the port the
`PORT` variable names, or on 4310 where it is unset:

```bash
yarn workspace api start
yarn workspace api test        # vitest; also: test:cov
yarn workspace api typecheck
yarn workspace api eslint
yarn workspace api lint        # eslint, then the Prettier check
```

What each script a workspace declares costs is
[Workspace Scripts](../../../monorepo/structure/scripts.md).

## Routes

The service answers five routes, and answers any other method and path with 404:

| Method | Path                 | Answer                                                 |
| ------ | -------------------- | ------------------------------------------------------ |
| `GET`  | `/items`             | Every item, sorted by name                             |
| `GET`  | `/items/:id`         | The one item, or 404 for an unknown id                 |
| `POST` | `/items/:id/restock` | The item with the body's quantity added to its stock   |
| `POST` | `/items/:id/consume` | The item with the body's quantity taken from its stock |
| `GET`  | `/low-stock`         | The items that need reordering                         |

Each item is serialized with its quantities and its price rendered as text, a `needsReorder` flag,
and a `stockStatus` of `out`, `low` or `ok`. A `POST` body is JSON of the form
`{ "amount": 1, "unit": "kg" }`, and the service answers 400 for a body that is empty, larger than
64 KB, not valid JSON or not of that form, and for a quantity the units refuse. Any other failure is
a 500.

The pantry lives in memory: the service seeds it from `src/seed.mts` at start, and nothing it
changes outlives the process.

## Boundary

A module belongs here when it receives a request, answers it, or starts the server. What a pantry
item is and how its stock changes belong to `@larder/pantry`, and the units and money an item is
measured in belong to `@larder/units`, so a handler calls those packages and holds no pantry rule of
its own.

## Source Layout

`src/` holds one module per stage of a request at its root, from matching the route through running
its handler to reading and writing the JSON body, beside the entry file `main.mts` and the seed
data. `tests/` mirrors `src/` with one spec per module.

## Consumers

Nothing depends on the service, since it is an app. A client reaches it over HTTP.
