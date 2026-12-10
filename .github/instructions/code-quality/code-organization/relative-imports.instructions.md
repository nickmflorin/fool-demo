---
applyTo: 'apps/pantry-console/app/**/*.ts,apps/pantry-console/app/**/*.tsx,apps/pantry-console/app/**/*.mts,apps/pantry-console/app/**/*.cts,apps/kitchen/app/**/*.ts,apps/kitchen/app/**/*.tsx,apps/kitchen/app/**/*.mts,apps/kitchen/app/**/*.cts,apps/cookbook/app/**/*.ts,apps/cookbook/app/**/*.tsx,apps/cookbook/app/**/*.mts,apps/cookbook/app/**/*.cts,packages/capture/contract/src/**/*.ts,packages/capture/contract/src/**/*.mts,packages/capture/contract/src/**/*.cts,packages/library/src/**/*.ts,packages/library/src/**/*.mts,packages/library/src/**/*.cts'
description:
  'A module never aliases into itself: an import of something in the same feature is relative at any
  depth, and ~/ is reserved for a consumer crossing in'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/code-quality/code-organization/relative-imports.md by `yarn rules:build` — edit the library file, never this one -->

# Relative Imports

A module never aliases into itself:

- Inside a feature (a directory under `features/`, or any directory that is a module of its own),
  every import of something in that same feature is relative at any depth: `./ItemCard`,
  `../StartSessionControl`, `../../types`.
- The `~/` alias is reserved for a consumer crossing in from outside, such as a route importing a
  feature's component or one feature importing another's context.

```tsx
// features/larder/features/catalog/components/cards/TeamItemCard.tsx

// Disallowed: the import names the file's own directory through the alias, so the sibling reads as
// a dependency crossed into.
import { bookingPath } from '~/features/booking/paths';
import { ItemCard } from '~/features/larder/features/catalog/components/cards/ItemCard';

// Correct: the sibling is relative and the crossing keeps the alias, so the list says which is
// which.
import { bookingPath } from '~/features/booking/paths';

import { ItemCard } from './ItemCard';
```

- A sub-feature is a module of its own, so it and its parent reach each other through the alias, as
  two features do, per `docs/wiki/practices/monorepo/structure/ui-workspaces/features.md`.

```tsx
// features/orders/features/refunds/components/RefundForm.tsx

// Correct: the parent is another module, so the sub-feature crosses into it through the alias.
import { OrderTotal } from '~/features/orders/components/OrderTotal';

// Disallowed: a relative path into the parent, written as though the two were one module.
import { OrderTotal } from '../../../components/OrderTotal';
```

## Converting One Regroups It

- **A relative value import sits below the `~/` block, and a relative type import sits above it.**
  Converting an alias import to a relative one moves it under `import-x/order` that way.
- **The ordering is never reasoned about while converting.** The `Stop` fixer makes the move.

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

## What This Does Not Govern

Whether an import goes through a barrel or names the concrete module is
`docs/wiki/practices/code-quality/code-organization/browser-bundle-imports.md`; this rule fixes how
the specifier is written once the target is chosen. A workspace without the `~/` alias has no
crossing to mark and imports relatively throughout.

## Applying the Convention

A feature aliasing into itself is one search away:

```bash
# Files in one feature that reach their own feature through the alias.
git grep -n "from '~/features/larder" -- 'apps/kitchen/app/features/larder/**'
```

- **A file a change edits converts every self-aliased import it holds, not only the ones on edited
  lines.** The `Stop` fixer regroups them.
