---
description:
  'A subset of a union is listed with Subset or narrowed with Exclude, and a subset with runtime
  members derives its type from its array'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.typing.exhaustiveness']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/exhaustiveness.md -->

# Union Subset Types

<!-- illustrative-names: @larder/lib -->

This rule governs a type that names a subset of a union, under
`.rule-library/code-quality/typescript/exhaustiveness.md`.

- **List a type-only subset with `Subset`, or remove members with `Exclude`.**

```typescript
import type { Subset } from '@larder/lib/types';

type TabledBrand = Subset<Brand, 'company' | 'course' | 'skill'>;

type MutableStatus = Exclude<Status, 'archived' | 'deleted'>;
```

- **A subset named by listing members is `Subset`, never `Extract` or a bare literal union.**
- **A tooling workspace imports `Subset` from `@tooling/lib/types`, and every other workspace from
  `@larder/lib/types`, because a tooling package imports no product workspace.**
- **`Extract` stays correct for a subset selected by shape or pattern, which lists no member:
  `Extract<Event, { type: 'open' }>`.**

```typescript
type Brand = 'company' | 'course' | 'skill';

// Correct: renaming 'company' in `Brand` is a compile error on this line.
type TabledBrand = Subset<Brand, 'company' | 'course'>;

// Disallowed: renaming 'company' in `Brand` leaves this compiling, as `'course'` alone.
type TabledBrand = Extract<Brand, 'company' | 'course'>;
```

- **Where the subset is iterated, rendered, or checked by a guard, derive the type from the array.**
- **`Subset` does not redeem a separate declaration of the type and the array.**

The form for runtime members, an array constrained with `as const satisfies readonly Parent[]`, and
the ban on declaring the type and the array apart are
`docs/wiki/practices/code-quality/typescript/type-guards.md`.

```typescript
type Status = 'active' | 'archived' | 'draft';

// Disallowed: two declarations of one set. The annotation checks membership and never coverage, so
// deleting 'draft' from the array compiles and the guard then rejects a member the type admits.
export type FilterableStatus = Subset<Status, 'active' | 'draft'>;

export const FilterableStatuses: readonly FilterableStatus[] = ['active', 'draft'];

// Correct: the array is the one declaration, the type is read off it, and the guard, every
// `Record<FilterableStatus, T>` and every dispatch move with it.
export const FilterableStatuses = ['active', 'draft'] as const satisfies readonly Status[];

export type FilterableStatus = (typeof FilterableStatuses)[number];
```

- **A parent union with runtime members of its own is declared the same way, per
  `docs/wiki/practices/code-quality/typescript/type-guards.md`.**
- **Invert an existing hand-written parent into an array only as a deliberate change made on its
  own, never as a cleanup.**
