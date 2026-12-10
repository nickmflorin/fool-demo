<!-- Rule-sync: 6c3d29616136 -->

# Relative Imports

A module never aliases into itself: an import of something in the same feature is relative at any
depth, and `~/` is reserved for a consumer crossing in.

## Content

The `~/` alias resolves to a workspace's source root (`app/` in the three React Router workspaces,
`src/` in the capture contract and the library), and any file in the workspace can name any other
through it. That is what makes it easy to misuse. A file inside
`features/larder/features/catalog/components/cards/` can reach its own sibling as
`~/features/larder/features/catalog/components/cards/ItemCard` and as `./ItemCard`: both compile,
and both resolve to the same module. The difference is what the import list then says to a reader.

An import list is the one place a module states what it depends on, and the alias is the one mark in
it that distinguishes a dependency from an internal. Reserved for crossings, the alias makes the
list legible at a glance: every `~/` line is something this module rests on, every relative line is
something it is made of. Spent on internals as well, the mark means nothing, and the reader has to
resolve each path against the file's own location to learn which is which. That resolution is the
work the alias existed to remove.

### What Belongs Here

This page sets how an import specifier is written once its target is chosen: relative for an
internal, aliased for a crossing, and regrouped after a conversion from one to the other.

### What Does Not

Two neighboring subjects have pages of their own:

- **Whether an import names a barrel or a concrete module**:
  [Browser Bundle Imports](./browser-bundle-imports.md)
- **Which direction an edge between workspaces may point**:
  [Dependency Direction](../../monorepo/dependencies/dependency-direction.md)

A workspace without the `~/` alias has no crossing to mark, so it imports relatively throughout and
nothing on this page reaches it.

## Relative Inside a Feature, Aliased Across Its Boundary

Inside a feature (a directory under `features/`, or any directory that is a module of its own),
every import of something in that same feature is relative, at any depth: `./ItemCard`,
`../StartSessionControl`, `../../types`. The alias is for a consumer crossing in from outside: a
route importing a feature's component, one feature importing another's context, a shared hook
reached from anywhere.

```tsx
// features/larder/features/catalog/components/cards/TeamItemCard.tsx

// Disallowed: the import names the file's own directory through the alias, so the sibling reads
// as a dependency crossed into.
import { bookingPath } from '~/features/booking/paths';
import { ItemCard } from '~/features/larder/features/catalog/components/cards/ItemCard';

// Correct: the sibling is relative and the crossing keeps the alias, so the list says which is
// which.
import { bookingPath } from '~/features/booking/paths';

import { ItemCard } from './ItemCard';
```

Depth is not a reason to switch. `../../types` is a relative path a reader resolves in one glance,
and a module deep enough for its relative paths to become unreadable is a module whose layout wants
attention rather than an alias.

A sub-feature, a feature held in its parent's `features/` folder, is a module of its own, so it and
its parent reach each other through the alias as two features do, though one sits inside the other's
directory. A relative path between them would read as one module, and the boundary
[Feature Imports](../../monorepo/structure/ui-workspaces/feature-imports.md) counts would disappear
from the import list:

```tsx
// features/orders/features/refunds/components/RefundForm.tsx

// Correct: the parent is another module, so the sub-feature crosses into it through the alias.
import { OrderTotal } from '~/features/orders/components/OrderTotal';

// Disallowed: a relative path into the parent, written as though the two were one module.
import { OrderTotal } from '../../../components/OrderTotal';
```

## Converting an Alias Import Regroups It

An alias specifier and a relative one are not interchangeable in the import list, because
`import-x/order` sorts by group and the two fall in different ones. The shared configuration in
`tooling/eslint/src/configs/base/import.mjs` places `~/` paths in an `internal` group, relative
paths in the `parent`, `sibling` and `index` groups below it, and type imports in a group of their
own above `internal`, with a blank line between groups. So converting an alias import to a relative
one moves it: a value import drops out of the `~/` block into the relative block beneath, and a type
import rises above the `~/` block.

```tsx
// Correct: the relative type import sits above the `~/` block, and the relative value import below.
import type { ItemCardProps } from './ItemCard';

import { bookingPath } from '~/features/booking/paths';

import { ItemCard } from './ItemCard';

// Disallowed: both relative imports stay in the `~/` group, an order `import-x/order` reports.
import { bookingPath } from '~/features/booking/paths';
import type { ItemCardProps } from './ItemCard';
import { ItemCard } from './ItemCard';
```

The move is the fixer's. `import-x/order` carries a fixer, and the check runner, the hook that runs
the repository's checkers on a schedule, applies it at `Stop`, when an agent's turn ends. It fixes
the whole changed set there, so the ordering is never reasoned about while converting: the specifier
is rewritten and the regrouping arrives with the turn's end ([Write Scope](../../write-scope.md)).

## Applying the Convention

A feature aliasing into itself is one search away:

```bash
# Files in one feature that reach their own feature through the alias.
git grep -n "from '~/features/larder" -- 'apps/kitchen/app/features/larder/**'
```

A file a change edits converts every self-aliased import it holds, not only the ones on edited
lines, and the `Stop` fixer regroups them.
