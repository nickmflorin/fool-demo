# @larder/units

`@larder/units` holds the quantity and money value types that the pantry model, the api and the
`larder` command-line tool share: the units a quantity is measured in and the conversions between
them, money held as an integer count of minor units, and the totals of priced lines.

## Sections

This module has no pages beside its index, because each of its subjects fits in a paragraph. The
workspace's primary information follows `## Content`.

## Content

The package lives at `packages/units` and is a yarn workspace of the `reusable` sub-type, delivered
just-in-time: its `exports` map points at the `.mts` sources, and Node runs them directly with no
compile step.

### What Belongs Here

This module describes what the package declares, how its sources are arranged, and which workspaces
consume it.

### What Does Not

Two neighboring subjects have pages of their own:

| Not this                                         | It goes here instead                         |
| ------------------------------------------------ | -------------------------------------------- |
| The pantry item, its stock and its reorder rules | [@larder/pantry](../pantry/index.md)         |
| A convention the package's code must follow      | [practices/](../../../../practices/index.md) |

## Stack

The package is TypeScript in `.mts` files with no runtime dependency, tested with Vitest and
measured with the Istanbul coverage provider.

## Commands

The package has no build or compile script, because nothing is emitted:

```bash
yarn workspace @larder/units test        # vitest; also: test:cov
yarn workspace @larder/units typecheck
yarn workspace @larder/units eslint
yarn workspace @larder/units lint        # eslint, then the Prettier check
```

What each script a workspace declares costs is
[Workspace Scripts](../../../monorepo/structure/scripts.md).

## Public Surface

The `exports` map has one entry, `.`, which points at `src/index.mts`. That file re-exports every
public name of the package:

- **Quantities**: the `Unit`, `Dimension` and `Quantity` types, `quantity`, which refuses an amount
  that is negative or not finite, `convert`, which converts between units of one dimension, and
  `add`, `subtract`, `compare`, `dimensionOf` and `formatQuantity`
- **Money**: the `Currency`, `Money` and `PricedLine` types, `money`, which refuses a count of minor
  units that is not an integer, `format`, `formatMinor`, which renders an amount under one major
  unit in minor units (`45¢`, `99p`, `45c`) and any other amount as `format` does, `lineTotal`,
  which returns what one priced line costs, and `totalOf`, which returns the total of the priced
  lines in one currency
- **Errors**: `UnitMismatchError`, which `convert` throws for two units of different dimensions, and
  its `UnitMismatchErrorFields`

## Boundary

A module belongs here when it declares a value that measures or prices something, or arithmetic over
such values, and knows nothing about a pantry. The pantry item, which pairs a quantity with a
threshold and a price, belongs to `@larder/pantry`, and rendering a table of items belongs to the
`larder` command-line tool.

## Source Layout

`src/` holds one module per kind of value at its root, with the error each one throws in
`errors.mts`, and `index.mts` re-exports the public names of all of them. `tests/` mirrors `src/`
with one spec per module.

## Consumers

The workspaces its `workspace.dependents` lists import it through its one entry: `@larder/pantry`,
`api` and `larder`.

```typescript
// Correct: the package name resolves through the exports map to src/index.mts.
import { quantity } from '@larder/units';

// Disallowed: a relative path into the package, which skips the exports map.
import { quantity } from '../../packages/units/src/quantity.mts';
```
