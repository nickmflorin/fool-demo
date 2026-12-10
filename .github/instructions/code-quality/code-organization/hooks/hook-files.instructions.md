---
applyTo: 'apps/pantry-console/**/*.ts,apps/pantry-console/**/*.tsx,apps/pantry-console/**/*.mts,apps/pantry-console/**/*.cts,packages/auth/**/*.ts,packages/auth/**/*.tsx,packages/auth/**/*.mts,packages/auth/**/*.cts,packages/cms/**/*.ts,packages/cms/**/*.tsx,packages/cms/**/*.mts,packages/cms/**/*.cts,apps/kitchen/**/*.ts,apps/kitchen/**/*.tsx,apps/kitchen/**/*.mts,apps/kitchen/**/*.cts,apps/cookbook/**/*.ts,apps/cookbook/**/*.tsx,apps/cookbook/**/*.mts,apps/cookbook/**/*.cts,ui/**/*.ts,ui/**/*.tsx,ui/**/*.mts,ui/**/*.cts'
description:
  'A file exports at most one hook; hooks that are related and cannot be consolidated are grouped in
  a folder, one file each'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/code-quality/code-organization/hooks/hook-files.md by `yarn rules:build` — edit the library file, never this one -->

# Hook Files

This rule sets what a file may export as hooks, how related hooks are grouped, and what to check
before adding a hook. What a hook file is named is
`docs/wiki/practices/code-quality/code-organization/file-names.md`, and where a module's hooks sit
is `docs/wiki/practices/code-quality/code-organization/modularization.md`.

## A File Exports at Most One Hook

- **A file exports at most one hook.** A second exported hook moves to a file of its own.
- **A file may keep a module-local hook**, which it declares and does not export, as a component
  file may keep a module-local component.
- **An `index` barrel that re-exports a folder's hooks passes**, because it declares none of them.
  Whether a folder carries one is
  `docs/wiki/practices/code-quality/code-organization/hooks/hook-barrels.md`.
- **Apply _A Value Derived From One Source Is a Property of That Source's Hook_ while the hook is
  written**, because `larder/one-hook-per-file` counts a file's exported hooks and cannot judge
  whether two hooks should have been one.

```typescript
// features/sessions/hooks/use-session-filters.ts
export interface SessionFilters {
  readonly status: string;
  readonly itemId: string | null;
}

// Correct: one exported hook, and the type its consumers name.
export const useSessionFilters = (): SessionFilters => {
  /* ... */
};

// Correct: the second hook is module-local, so the file still exports one.
const useStatusParam = (): string => {
  /* ... */
};

export const useSessionFilters = (): SessionFilters => {
  /* ... */
};

// Disallowed: a second hook is exported beside the first, so it moves to a file of its own.
export const useSessionFilters = (): SessionFilters => {
  /* ... */
};

export const useItemParam = (): string | null => {
  /* ... */
};
```

## Related Hooks That Cannot Be Consolidated Share a Folder

- **Hooks that are related and cannot be consolidated are grouped in a hyphen-case folder**, one
  file each.
- **A hook cannot be consolidated with another where it reads a different source of data.**

```text
Correct: the related hooks share a hyphen-case folder, and each has a file of its own.
  features/sessions/hooks/session-list/
  ├── index.ts                  # re-exports the folder's light hooks
  ├── use-session-filters.ts
  ├── use-session-list.ts
  └── use-session-selection.ts

Disallowed: the related hooks share one file.
  features/sessions/hooks/session-list-hooks.ts
```

## A Value Derived From One Source Is a Property of That Source's Hook

- **Before adding a hook, check whether it derives from what an existing hook already reads.**
- **A value that several small hooks would each derive from one source of data belongs on one hook
  for that source**, returned as a property, rather than on a hook per value.

A list of sessions reads three sources, so it takes one hook per source, each returning an object:

| Source            | Hook                  | What the object holds                              |
| ----------------- | --------------------- | -------------------------------------------------- |
| The URL           | `useSessionFilters`   | The list's params, each parsed                     |
| The route params  | `useSessionSelection` | The open session's id, with its neighbors' ids     |
| The layout's data | `useSessionList`      | The frame the layout resolved, with derived values |

```typescript
export interface SessionList {
  readonly hasFilters: boolean;
  readonly status: string;
  readonly itemIds: readonly string[];
}

// Correct: the derived value is a property of the one hook that reads the layout's data.
export const useSessionList = (): SessionList => {
  const { status, itemIds } = useLoaderData<SessionsLayoutData>();
  return { hasFilters: status !== 'all' || itemIds.length > 0, status, itemIds };
};

// Disallowed: a hook for one value, derived from what useSessionList already reads.
export const useHasSessionFilters = (): boolean => {
  const { status, itemIds } = useSessionList();
  return status !== 'all' || itemIds.length > 0;
};
```

## Applying the Convention

The legacy forms are a file that exports a second hook, and a hook that returns one value derived
from what another hook already reads.
