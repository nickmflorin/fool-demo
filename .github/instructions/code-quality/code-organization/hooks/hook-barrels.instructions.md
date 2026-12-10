---
applyTo: 'apps/pantry-console/**/*.ts,apps/pantry-console/**/*.tsx,apps/pantry-console/**/*.mts,apps/pantry-console/**/*.cts,packages/auth/**/*.ts,packages/auth/**/*.tsx,packages/auth/**/*.mts,packages/auth/**/*.cts,packages/cms/**/*.ts,packages/cms/**/*.tsx,packages/cms/**/*.mts,packages/cms/**/*.cts,apps/kitchen/**/*.ts,apps/kitchen/**/*.tsx,apps/kitchen/**/*.mts,apps/kitchen/**/*.cts,apps/cookbook/**/*.ts,apps/cookbook/**/*.tsx,apps/cookbook/**/*.mts,apps/cookbook/**/*.cts,ui/**/*.ts,ui/**/*.tsx,ui/**/*.mts,ui/**/*.cts'
description:
  'A hooks folder carries an index only where its hooks need exposing outside it and what it exports
  is light; a hook with a heavy dependency stays out and is imported by its concrete path'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/code-quality/code-organization/hooks/hook-barrels.md by `yarn rules:build` — edit the library file, never this one -->

# Hook Barrels

`hooks/`, or a folder under it, carries an `index.ts` only where its hooks need exposing outside
that folder and one of two cases holds:

- **What the index exports is light**, which is the usual case.
- **Every hook the index exports imports the same heavy dependency**, which is the rare case.

The rest of the rule decides what is heavy and what sits outside the index:

- **Heavy means a third-party UI library, or a similar dependency, that is not already in the
  bundle.** `react`, `react-router` and anything else already bundled regardless do not count.
- **A hook's weight includes what it imports in turn.**
- **A hook with a heavy dependency stays out of an index of light hooks**, and is imported by its
  concrete path.
- **A mixed folder is correct**: the light hooks sit in the index, and the heavy ones sit beside it.
- **A consumer imports a hook through the index that exports it**, and an excluded hook by its
  concrete path.
- **In a package, an excluded heavy hook needs its own entry in the `exports` map**, since a
  wildcard is refused, per `docs/wiki/practices/monorepo/structure/explicit-exports.md`.

```text
Correct: the index holds the light hooks, and the hook importing the charting library stays out.
  features/sessions/hooks/
  ├── index.ts                  # re-exports use-session-clock and use-session-search
  ├── use-engagement-chart.ts   # imports the charting library
  ├── use-session-clock.ts
  └── use-session-search.ts

Disallowed: the index holds the hook that imports the charting library.
  features/sessions/hooks/
  ├── index.ts                  # re-exports all three hooks
  ├── use-engagement-chart.ts   # imports the charting library
  ├── use-session-clock.ts
  └── use-session-search.ts
```

```typescript
// Correct: the light hook comes through the index, and the excluded hook by its concrete path.
import { useSessionClock } from '~/features/sessions/hooks';
import { useEngagementChart } from '~/features/sessions/hooks/use-engagement-chart';

// Disallowed: the index exports this hook, so a consumer does not reach past it.
import { useSessionClock } from '~/features/sessions/hooks/use-session-clock';
```

## Applying the Convention

The legacy form is an index of light hooks that also exports a heavy one.
