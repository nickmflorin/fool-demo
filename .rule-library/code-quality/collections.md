---
description:
  'An array the code did not create is reordered by copy, a lookup repeated across a collection goes
  through a Set or a Map built once, and a constant regular expression is declared at module scope
  and never shares its lastIndex through test or exec'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.data', 'performance.compute']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/collections.md -->

# Collections

This rule covers reordering an array, searching one repeatedly, and holding a regular expression.
Nothing lints any of them: `unicorn/no-array-sort`, `unicorn/no-array-reverse` and
`unicorn/prefer-set-has` are installed and not enabled in
`tooling/eslint/src/configs/base/unicorn.mjs`.

## Reordering an Array Copies It

- **An array the function did not create (a parameter, a prop, state, loader data, a cached or
  module-scope array) is never reordered with `sort`, `reverse` or `splice`, and never written
  through an index.**
- **The copying methods replace them: `toSorted`, `toReversed`, `toSpliced`, and `with` for one
  element.** `[...items].sort(compare)` is written `items.toSorted(compare)`.
- **An in-place `sort` or `reverse` stays correct on an array the same function built, written as a
  statement of its own.**

```typescript
interface Sitting {
  readonly id: string;
  readonly startedAt: number;
}

const byStart = (a: Sitting, b: Sitting): number => a.startedAt - b.startedAt;

// Disallowed: `sort` reorders the caller's array and returns that same array, so asking for the
// chronological order changes the order every other reader of `sittings` sees.
const chronological = (sittings: Sitting[]): Sitting[] => sittings.sort(byStart);

// Correct: `toSorted` returns a sorted copy, and the caller's array keeps its order.
const chronological = (sittings: Sitting[]): Sitting[] => sittings.toSorted(byStart);
```

## A Repeated Lookup Goes Through a Set or a Map

- **A membership test repeated for each element of another collection goes through a `Set` built
  once, before the iteration, and is tested with `has`, never with `includes` on an array.**
- **A lookup by key repeated for each element of another collection goes through a `Map` built once,
  before the iteration, keyed on what is looked up, and is read with `get`, never with `find`.**
- **Building the `Set` or the `Map` inside the callback is the same defect.**
- **The `Set` or the `Map` is declared as one expression: `new Set(ids)`,
  `new Map(larder.map(item => [item.id, item]))`.**
- **A single test or lookup stays `includes` or `find`, and so does a test against a fixed literal
  of a few members, such as a tuple of units declared `as const`.**
- **A `get` that misses is handled as `docs/wiki/practices/code-quality/style/lookup-misses.md`
  requires: thrown, logged with the dropped ids, or a documented silent fallback.**

```typescript
interface Session {
  readonly id: string;
  readonly itemId: string;
}

// Disallowed: `includes` scans the archived ids once per session, so the cost grows with the
// product of the two lists.
const activeSessions = (sessions: Session[], archivedIds: string[]): Session[] =>
  sessions.filter(session => !archivedIds.includes(session.id));

// Correct: the set is built once, and each session costs one `has`.
const activeSessions = (sessions: Session[], archivedIds: string[]): Session[] => {
  const archived = new Set(archivedIds);
  return sessions.filter(session => !archived.has(session.id));
};
```

```typescript
interface Session {
  readonly id: string;
  readonly itemId: string;
}

interface Item {
  readonly id: string;
  readonly name: string;
}

// Disallowed: `find` scans every item for every session, so the join costs the product of the
// two lists.
const withItems = (sessions: Session[], larder: Item[]) =>
  sessions.map(session => {
    const item = larder.find(candidate => candidate.id === session.itemId);
    if (item === undefined) {
      throw new Error(`Session "${session.id}" references item "${session.itemId}".`);
    }
    return { ...session, item };
  });

// Correct: the map is built once, and each session costs one `get`. The miss is handled exactly
// as before, because the ids are an invariant.
const withItems = (sessions: Session[], larder: Item[]) => {
  const itemsById = new Map(larder.map(item => [item.id, item]));
  return sessions.map(session => {
    const item = itemsById.get(session.itemId);
    if (item === undefined) {
      throw new Error(`Session "${session.id}" references item "${session.itemId}".`);
    }
    return { ...session, item };
  });
};
```

## A Constant Pattern Is Declared Once and Holds No State

- **A regular expression built from no runtime value is a module-scope constant, named for what it
  matches (`style/variable-naming.md`), never a literal inside a function body or a callback, where
  it is built again on every call.**
- **A module-scope pattern carrying the `g` or `y` flag is never passed to `test` or `exec`, which
  advance its `lastIndex` on a match, so the next call from any caller, `matchAll` included, starts
  searching from there.**
- **A module-scope pattern that needs `g` is used only through the `String` methods: `replace`,
  `replaceAll`, `match`, `matchAll`, `split` and `search`.**

```typescript
// Disallowed: the pattern is built again for every line of every transcript.
const linesWithTimestamps = (lines: string[]): string[] =>
  lines.filter(line => /^\[\d{2}:\d{2}:\d{2}\]/.test(line));

// Correct: the pattern is built once, when the module loads, and named for what it matches.
const TranscriptTimestamp = /^\[\d{2}:\d{2}:\d{2}\]/;
const linesWithTimestamps = (lines: string[]): string[] =>
  lines.filter(line => TranscriptTimestamp.test(line));
```

```typescript
// Disallowed: `g` makes the shared pattern stateful. The first call leaves `lastIndex` after the
// match, so the second call on the same line searches from there and finds nothing.
const ItemMention = /@item\b/g;
const mentionsItem = (line: string): boolean => ItemMention.test(line);
mentionsItem('ask @item about pacing'); // true
mentionsItem('ask @item about pacing'); // false

// Correct: without `g` the pattern holds no position, so every call searches the whole line.
const ItemMention = /@item\b/;
const mentionsItem = (line: string): boolean => ItemMention.test(line);
mentionsItem('ask @item about pacing'); // true
mentionsItem('ask @item about pacing'); // true
```
