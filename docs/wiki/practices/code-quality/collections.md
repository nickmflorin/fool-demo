<!-- Rule-sync: e5313d365560 -->

# Collections

This page argues how TypeScript code reorders an array, searches one repeatedly, and holds a regular
expression.

## Content

Reordering an array, searching one repeatedly and holding a regular expression each have an obvious
form that reads as harmless and carries a cost the line does not show. `sort` reads as an expression
that produces a sorted list, and it rewrites the list the caller handed in. `includes` and `find`
inside a `filter` or a `map` read as one cheap check per element, and each one scans the whole of
another collection. A regular expression hoisted to module scope reads as a constant, and with the
`g` flag it carries a position from one call into the next. None of the three fails at the line that
causes it: the symptom is a list that changes order somewhere else, a page that slows as the data
grows, or a check that answers differently on its second call.

No lint rule checks any of the three requirements on this page today. `eslint-plugin-unicorn` ships
`no-array-sort`, `no-array-reverse` and `prefer-set-has`, and
`tooling/eslint/src/configs/base/unicorn.mjs` enables none of them, so the rule is applied while the
code is written and checked in review.

### What Belongs Here

This page decides which array methods may reorder an array, when a repeated lookup goes through a
`Set` or a `Map`, and where a constant regular expression is declared and which methods may use it.

### What Does Not

Four neighboring subjects have pages of their own:

- **What a lookup does when it misses**: [Lookup Misses](./style/lookup-misses.md)
- **How a collection is assembled in one expression**: [Variable Economy](./variable-economy.md)
- **What a module-scope constant is named**: [Variable Naming](./style/variable-naming.md)
- **When a computation inside a component is memoized**:
  [Memoize Only an Expensive Computation](./react/re-renders/memoization-cost.md)

## Reordering an Array Copies It

`sort`, `reverse` and `splice` change the array they are called on, and `sort` and `reverse` then
return that same array. The return value is what makes the mutation easy to miss: a line such as
`return sittings.sort(byStart)` looks like it derives a new list, and the caller who passed
`sittings` finds it reordered with no assignment anywhere in sight. Where the array is shared, the
damage travels further. A React prop or a piece of state reordered in place keeps its identity, so a
memoized child comparing references sees no change and renders the old order. A cached array on the
api server, reordered by one request, comes back reordered to every request after it.

ECMAScript 2023 (ES2023) added a copying twin for each method: `toSorted`, `toReversed`,
`toSpliced`, and `with` for replacing one element. `tooling/tsconfig/src/tsconfig.base.json` targets
ES2023, so the copying methods are typed in every workspace that extends it without narrowing `lib`,
and each costs one allocation, the same cost as the `[...items].sort()` idiom it replaces.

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

Writing through an index is the same mutation without a method name to warn the reader: an
assignment to `sittings[0]` changes the caller's array as `splice` would. `with` returns a copy
carrying the one replaced element.

```typescript
// Disallowed: the assignment replaces the first sitting in the caller's array, which every other
// reader of `sittings` now sees.
const withOpening = (sittings: Sitting[], opening: Sitting): Sitting[] => {
  sittings[0] = opening;
  return sittings;
};

// Correct: `with` returns a copy with the first sitting replaced, and the caller's array is left
// as it was.
const withOpening = (sittings: Sitting[], opening: Sitting): Sitting[] => sittings.with(0, opening);
```

The rule reaches an array the function did not create. An array the function built itself, such as
the result of a `map` a few lines above, has no other holder, so sorting it in place in a statement
of its own changes nothing anyone else reads, and the copy would only cost an allocation.

## A Repeated Lookup Goes Through a Set or a Map

A membership test or a lookup by key inside an iteration over another collection multiplies: a
`filter` over a thousand sessions that calls `includes` on a thousand archived ids makes up to a
million comparisons, where building a `Set` first makes two thousand steps. The quadratic form is
invisible at the sizes a developer tests with and surfaces in production, where both lists grow
together. Building the `Set` or the `Map` once, before the iteration, turns each test into a
constant-time `has` or `get`.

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

The threshold is repetition over data, not the method. A single `includes` or `find` stays as it is,
because a `Set` built for one test costs more than the scan it replaces. A test against a fixed
literal of a few members, such as a type guard checking a value against a tuple of units declared
`as const`, stays `includes` too: the literal never grows, so there is no product to avoid.

### A Map Lookup Still Handles Its Miss

Replacing `find` with `Map.get` changes the cost of the lookup and nothing about what a miss means.
Both return `undefined` for an absent key, and [Lookup Misses](./style/lookup-misses.md) decides
what happens next: a throw naming the id where the ids are an invariant, a logged drop where the
reference is soft, and a documented silent fallback where absence is the normal case. The two halves
of the join in this subsection handle the miss identically, so the only difference between them is
the search:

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

The `Map` is declared as one expression, `new Map(larder.map(item => [item.id, item]))`, rather than
filled by a loop of `set` calls, for the reason [Variable Economy](./variable-economy.md) gives for
every collection: its shape is visible where it is named.

## A Constant Pattern Is Declared Once and Holds No State

A regular expression literal inside a function body is evaluated on every call, and each evaluation
produces a new `RegExp` object. Declaring a pattern that depends on no runtime value at module scope
builds it once, when the module loads, and gives it a name, which a pattern needs more than most
literals because its meaning is the hardest part of it to read.

```typescript
// Disallowed: the pattern is built again for every line of every transcript.
const linesWithTimestamps = (lines: string[]): string[] =>
  lines.filter(line => /^\[\d{2}:\d{2}:\d{2}\]/.test(line));

// Correct: the pattern is built once, when the module loads, and named for what it matches.
const TranscriptTimestamp = /^\[\d{2}:\d{2}:\d{2}\]/;
const linesWithTimestamps = (lines: string[]): string[] =>
  lines.filter(line => TranscriptTimestamp.test(line));
```

Saving the allocation is the lesser reason to hoist a pattern. Hoisting also shares one `RegExp`
object between every call, and that sharing is why a shared pattern must never carry its position
between calls, a requirement about correctness rather than cost.

### A Shared Pattern Never Carries Its Position Between Calls

A pattern with the `g` or `y` flag keeps a `lastIndex`, the position its next search starts from.
`test` and `exec` advance it past every match and reset it only when a search fails. Inside a
function body that state dies with the call; on a module-scope pattern it outlives the call, so one
caller's match moves the starting point of the next caller's search, and the same input answers
`true` and then `false`.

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

`test` finds a match anywhere in the string without `g`, so a pattern that is only tested never
needed the flag. A pattern that does need it, to replace or collect every match, stays safe at
module scope as long as it never reaches `test` or `exec`. `replace`, `replaceAll` and `match` reset
`lastIndex` to zero when they finish, and `matchAll`, `split` and `search` leave it where it was, so
a pattern used only through those six always starts from zero. `matchAll` is the one that shows why
the ban on `test` and `exec` has no exception: it starts from the pattern's current `lastIndex`, so
a single matching `test` elsewhere in the module makes it skip the start of the next string it
reads.
