<!-- Rule-sync: 6966fcdd7654 -->

# Hook Files

This page argues why a file exports at most one hook, why related hooks that cannot be consolidated
share a folder, and why a value derived from one source of data is a property of that source's hook
rather than a hook of its own. These rules do not reach a test file: a `*.test.*` or `*.spec.*` file
is outside them.

## Content

The rules on this page share one concern: how a reader finds a hook, and how state reaches the code
that reads it. A file named for one hook answers the first, and one hook per source of data answers
the second.

### What Belongs Here

This page sets what a file may export as hooks, how related hooks are grouped, and what to check
before adding a hook.

### What Does Not

Four neighboring subjects have pages of their own:

| Not this                            | It goes here instead                                 |
| ----------------------------------- | ---------------------------------------------------- |
| What a hook file is named           | [File Names](../file-names.md)                       |
| Where a module's hooks sit          | [Modularization](../modularization.md)               |
| What a component file may export    | [Component Files and Folders](../component-files.md) |
| Whether a hooks folder has an index | [Hook Barrels](./hook-barrels.md)                    |

## A File Exports at Most One Hook

A file exports at most one hook, and a second exported hook moves to a file of its own. The first
reason is finding the hook: a reader who knows a hook's name knows its file, and a file exporting
two hooks has a name that is true of only one of them. The second reason is the spec. A spec that
mocks a module replaces everything the module exports, so a module exporting one hook is mocked as
exactly that hook, and a module exporting two makes every spec of one consumer take a position on
the other.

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

Neither reason reaches a hook the file keeps to itself. A module-local hook has no importer to
mislead and no spec to mock it apart, so a file may keep one, as a component file may keep a
module-local component. An `index` barrel that re-exports a folder's hooks passes for a similar
reason: it declares none of them, so each hook still has a file named for it. Whether a folder
carries one is [Hook Barrels](./hook-barrels.md).

`larder/one-hook-per-file` counts a file's exported hooks, and that count is all it can read. Two
files that each export one hook pass it, whether or not the two should have been one hook, so the
check in
[A Value Derived From One Source Is a Property of That Source's Hook](#a-value-derived-from-one-source-is-a-property-of-that-sources-hook)
is applied while the hook is written.

## Related Hooks That Cannot Be Consolidated Share a Folder

Hooks that are related and cannot be consolidated are grouped in a hyphen-case folder, one file
each. A hook cannot be consolidated with another where it reads a different source of data. The
folder states that the hooks belong together without giving up what one file per hook buys, and it
costs a consumer nothing, because the path of each hook still names it:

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

Before adding a hook, check whether it derives from what an existing hook already reads. A value
that several small hooks would each derive from one source of data belongs on one hook for that
source, returned as a property. Small value hooks that call each other hide how state flows, because
no single file shows where a value comes from: a reader follows each call to the next hook until one
finally reads something. A list served by about two dozen such hooks makes every question about its
state a walk through that chain.

One hook per source replaces the chain with a table a reader can hold in mind. A list of sessions
reads three sources, so it takes three hooks, each returning an object:

| Source            | Hook                  | What the object holds                              |
| ----------------- | --------------------- | -------------------------------------------------- |
| The URL           | `useSessionFilters`   | The list's params, each parsed                     |
| The route params  | `useSessionSelection` | The open session's id, with its neighbors' ids     |
| The layout's data | `useSessionList`      | The frame the layout resolved, with derived values |

A reader asking where `hasFilters` comes from then opens one file, and the derivation sits beside
the read it derives from:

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

### What One Hook per Source Costs

One hook per source has two costs. A consumer that wants one value receives the whole object, and a
spec of that consumer mocks a larger shape than the one value it turns on. A partial-override
fixture answers the second: the fixture holds the whole shape once, each case overrides what it
turns on, and a property added to the hook changes one fixture rather than every case.

```typescript
const sessionFilters = (overrides: Partial<SessionFilters> = {}): SessionFilters => ({
  status: 'all',
  itemId: null,
  ...overrides,
});

// Correct: the case names only the filter it turns on.
useSessionFilters.mockReturnValue(sessionFilters({ status: 'upcoming' }));

// Disallowed: the case repeats the whole shape, so a property added to the hook edits every case.
useSessionFilters.mockReturnValue({ status: 'upcoming', itemId: null });
```

### What One Hook per Source Rules Out

The rule refuses three shapes, and it leaves a hook over a different source alone:

- **A hook per value**: a hook that returns one value derived from what another hook already reads
- **A chain of value hooks**: small hooks that call each other, so a value's source is several files
  away
- **A shared file**: a `session-list-hooks.ts` that exports the related hooks together, which the
  one-hook limit refuses and the folder replaces

## Applying the Convention

These rules govern every new hook. A file that exports a second hook, and a hook that returns one
value derived from what another hook already reads, are migration debt rather than precedent. Each
moves into conformance when a change already edits it, and none is swept for as a side effect of
unrelated work.
