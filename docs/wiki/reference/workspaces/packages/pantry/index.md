# @larder/pantry

`@larder/pantry` holds the pantry model that the api and the `larder` command-line tool share: the
pantry item, the stock changes made to it, the rules that say when an item needs reordering or has
expired, and the pantry that holds the items.

## Sections

This module has no pages beside its index, because each of its subjects fits in a paragraph. The
workspace's primary information follows `## Content`.

## Content

The package lives at `packages/pantry` and is a yarn workspace of the `reusable` sub-type, delivered
just-in-time: its `exports` map points at the `.mts` sources, and Node runs them directly with no
compile step.

### What Belongs Here

This module describes what the package declares, how its sources are arranged, and which workspaces
consume it.

### What Does Not

Two neighboring subjects have pages of their own:

| Not this                                            | It goes here instead                         |
| --------------------------------------------------- | -------------------------------------------- |
| The quantity and money types an item is measured by | [@larder/units](../units/index.md)           |
| A convention the package's code must follow         | [practices/](../../../../practices/index.md) |

## Stack

The package is TypeScript in `.mts` files, tested with Vitest and measured with the Istanbul
coverage provider. Its one runtime dependency is `@larder/units`, whose `Quantity` and `Money` types
an item's stock, threshold and price are.

## Commands

The package has no build or compile script, because nothing is emitted:

```bash
yarn workspace @larder/pantry test        # vitest; also: test:cov
yarn workspace @larder/pantry typecheck
yarn workspace @larder/pantry eslint
yarn workspace @larder/pantry lint        # eslint, then the Prettier check
```

What each script a workspace declares costs is
[Workspace Scripts](../../../monorepo/structure/scripts.md).

## Public Surface

The `exports` map has one entry, `.`, which points at `src/index.mts`. That file re-exports every
public name of the package:

- **The item**: the `PantryItem` type, which carries an id, a name, a stock, a threshold, a case
  size, a unit price and an optional expiry date, and `pantryItem`, which validates one
- **Stock changes**: `restock` and `consume`, each of which returns a new item with its stock
  adjusted by a quantity
- **Rules**: `needsReorder`, which says whether an item needs reordering (an item at or below its
  threshold does), `reorderQuantityOf`, which returns 0 for an item that does not need reordering,
  `isExpired`, which compares an item's expiry date with the date it is given, and `expiresWithin`,
  which says whether an item's expiry date falls from a given day through the day a number of days
  later, both included
- **The pantry**: the `Pantry` class, which holds items by id and lists them sorted by name, with
  `lowStock` listing the items that need reordering and `expiringWithin` listing the items that
  expire within a number of days from a given day
- **Errors**: `InvalidItemError`, which `pantryItem` throws for an item that fails validation and
  `Pantry` throws for a repeated id, `ItemNotFoundError`, which `Pantry` throws for an unknown id,
  and `InvalidExpiryWindowError`, which `expiresWithin` throws for a start day or a number of days
  that is not valid

`pantryItem` refuses an item whose id or name is empty, whose case size is not a positive integer,
or whose stock and threshold are measured in different dimensions.

## Boundary

A module belongs here when it states a fact about a pantry item or the pantry that holds the items,
and reads or writes nothing outside memory. Reading a pantry from a file and writing it back belongs
to the `larder` command-line tool, serving the pantry over HTTP belongs to the api, and the units
and money an item is measured in belong to `@larder/units`.

## Source Layout

`src/` holds one module per concept of the model at its root, with the errors in `errors.mts`, and
`index.mts` re-exports the public names of all of them. `tests/` mirrors `src/` with one spec per
module.

## Consumers

The workspaces its `workspace.dependents` lists import it through its one entry: `api` and `larder`.

```typescript
// Correct: the package name resolves through the exports map to src/index.mts.
import { Pantry } from '@larder/pantry';

// Disallowed: a relative path into the package, which skips the exports map.
import { Pantry } from '../../packages/pantry/src/pantry.mts';
```
