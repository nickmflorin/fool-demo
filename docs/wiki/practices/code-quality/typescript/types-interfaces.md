<!-- Rule-sync: 5f40f8c99488 -->

# Types and Interfaces

This page sets how types and interfaces are declared, and what every declared property carries.

## Content

A property declared on a type or an interface is mutable unless it says otherwise, and that default
is backwards for almost everything this repository declares. Props interfaces, model types, options
objects and API payload shapes are all read by their consumers and written by nobody; the small
number of shapes that genuinely are written in place (an accumulator, a builder) are the exception,
and the exception is the thing worth marking.

So every declared property starts with `readonly`, and the modifier comes off only when assignment
after construction is genuinely required.

The modifier costs nothing. `readonly` is erased before the code runs: there is no runtime check, no
frozen object, no allocation. It is a compile-time marker and nothing else, which means there is no
budget to spend carefully: the only question is whether the property is written after construction.

What it buys is a defect class removed rather than a defect caught. Mutating a props object or a
shared model record is a bug that never reports itself: the write succeeds, the object is now
different for every other holder of the reference, and the symptom appears somewhere else entirely.
`readonly` turns that into a compile error at the write, which is the only place the fix belongs.

### What Belongs Here

This page decides when an object shape is declared as an `interface` and when as a `type`, and how
an interface a class implements is named. It sets the property modifier discipline for every
declared object shape (where `readonly` goes, what it governs, when it may be omitted, and the bar
for removing one that already exists) and the layout of the members themselves, which are never
separated by blank lines.

### What Does Not

Two neighboring subjects have pages of their own:

- **How a value is narrowed at runtime**: [Type Guards](./type-guards.md)
- **How an object literal is built from another object**: [Object Mapping](./object-mapping.md)

## Choosing Between an Interface and a Type

Declare an `interface` for object shapes by default, and reach for a `type` only where the shape
requires it.

Three cases take an interface:

- **Component props**: every props declaration
- **Class implementation signatures**: the contract a class declares with `implements`
- **Function parameter objects**: the shape a function destructures from a single options argument

The three cases share a property: each is a named contract that something else conforms to, which is
what an interface is for. An interface also produces better error messages at the conformance site,
because the compiler reports the interface by name rather than expanding a structural type inline.

The case that takes a `type` is an **index signature**, written or inferred, and it is mechanical
rather than stylistic. TypeScript gives a type alias an implicit index signature and does not give
one to an interface, so an interface fails where a `Record` is expected even when its properties
match exactly:

```typescript
interface ItemPayload {
  readonly slug: string;
}

type ItemPayloadAlias = {
  readonly slug: string;
};

declare const publish: (body: Record<string, unknown>) => void;
declare const fromInterface: ItemPayload;
declare const fromAlias: ItemPayloadAlias;

/* Disallowed: an interface has no implicit index signature, so it does not satisfy
   Record<string, unknown>, and the call fails with "Index signature for type 'string' is missing
   in type 'ItemPayload'." */
publish(fromInterface);

// Correct: the alias carries an implicit index signature, so it satisfies the Record constraint.
publish(fromAlias);
```

The reason the compiler treats interfaces and type aliases differently is declaration merging: an
interface can be reopened and extended by any later declaration, so TypeScript cannot prove its full
key set is known, and therefore cannot hand it an implicit index signature. A type alias is closed
at its declaration, so it can.

Declaration merging is why the rule is stated as a requirement rather than a preference: switching
an interface to a type alias to satisfy a `Record` constraint is the correct fix, not a workaround.

Also declare a `type` where an interface cannot express the shape at all: a union, a tuple, a mapped
or conditional type, or an alias of a primitive or function type.

## A Class's Contract Is Named `I` Plus the Class

A class that something else depends on can be depended on through an interface instead: the consumer
types its field, parameter or property by the contract, and the class is one implementation of it,
handed in at the point of construction. A spec then hands in another implementation without the
consumer changing, and so can a second production implementation the day one is needed.

The contract and its main implementation both want the same name, and one of them has to give way.
Where the contract takes the plain name, the class is pushed into a qualifier that describes its
mechanism (`HttpRosterClient`, `DefaultSessionStore`), and every construction site spells out a
detail the consumer was supposed to be insulated from. So the contract gives way instead: it takes
the class's name with an `I` in front, and the class keeps the plain one.

```typescript
// Correct: the contract and its class read as a pair, and the consumer depends on the contract.
export interface IRosterClient {
  listItems(cohortId: string): Promise<readonly Item[]>;
}

export class RosterClient implements IRosterClient {
  /* ... */
}

interface SittingSchedulerConfig {
  readonly roster: IRosterClient;
}

// Disallowed: the contract takes the plain name, so the class has to carry an implementation
// detail in its own to be told apart from it.
export interface RosterClient {
  listItems(cohortId: string): Promise<readonly Item[]>;
}

export class HttpRosterClient implements RosterClient {
  /* ... */
}
```

Where several classes implement one contract and none of them is named for it, no class can lend the
contract its name, so the contract takes `I` plus the role they share:

```typescript
// Correct: neither store is the contract's namesake, so the contract is named for the role.
export interface ISavedResponseStore {
  loadAll(subscriberId: string): Promise<readonly SavedResponse[]>;
}

export class PostgresSavedResponseStore implements ISavedResponseStore {
  /* ... */
}

export class InMemorySavedResponseStore implements ISavedResponseStore {
  /* ... */
}

// Disallowed: two classes implement the contract, and its plain name gives a reader no sign that a
// class stands behind it rather than a data shape.
export interface SavedResponseStore {
  loadAll(subscriberId: string): Promise<readonly SavedResponse[]>;
}

export class PostgresSavedResponseStore implements SavedResponseStore {
  /* ... */
}

export class InMemorySavedResponseStore implements SavedResponseStore {
  /* ... */
}
```

The prefix is a claim, and it is made only where it is true. A props interface, a data shape, an
options object and every other interface no class `implements` keeps its plain name. On a contract,
`I` tells the reader a class stands behind the type and can be swapped; on a shape nothing
implements, the same letter tells them something false, and it costs them a search to find out.

This departs from TypeScript's own guidance, which discourages the prefix on the grounds that a type
should be named for what it is rather than for being an interface. The objection holds for shapes,
which is why the rule leaves them alone. For a contract with an implementation of the same name, the
prefix is the cheapest way to let both keep it, and the qualifier it replaces is worse.

## `readonly` on Every Property

Every property of a declared object type starts with the modifier:

```typescript
interface ProfileCardProps {
  readonly name: string;
  readonly photoUrl?: string;
  readonly onSelect?: (id: string) => void;
}
```

The modifier applies to every named object type declaration without exception: props interfaces
above all, but equally model types, options objects, action results and configuration shapes.
Generated code includes the modifier on every property it declares.

## The Modifier Governs the Key, Not the Value

`readonly` on a property means the property cannot be reassigned. It says nothing about whether the
value it holds is itself immutable, and it is not a requirement that the value type be made
immutable too.

```typescript
interface ChartProps {
  // Correct: the property is readonly; the array value type may remain mutable.
  readonly series: number[];
}

interface ChartProps {
  // Disallowed: the value is made readonly in place of the key, so `series` itself can still be
  // reassigned.
  series: readonly number[];
}
```

`readonly series: number[]` is complete and correct as written. Whether the array should also be
`readonly number[]`, or the nested object wrapped in `Readonly<...>`, is a separate decision made on
the merits of that value (usually yes for data crossing a module boundary, usually irrelevant for a
local shape), and it is never a reason to consider the property modifier unfinished.

## Omitting `readonly`

Omission is justified only when assignment to that property after construction is genuinely
required: an accumulator whose fields are written as it fills, a builder object assembled across
several statements. When a type must permit mutation, omit the modifier on **exactly the properties
that are assigned**, never across the whole type. The shape is then self-documenting about which
fields are in play.

The same bar applies in reverse, and this is the direction that gets violated under pressure: never
remove an existing `readonly` to make code compile or to silence a type error. The error is
reporting a write to a shape that was declared not to be written; the fix is at the write. Copy with
a spread, build the object in one expression, or introduce a deliberately mutable local type. If
mutating the original really is critical to the design, that is a decision to make explicitly rather
than by deleting a modifier that is in the way.

## No Blank Line Between Members

The members of an interface, a type literal or an object literal are never separated by blank lines,
and especially not when each carries its own JSDoc block, which is the case where the blank line
looks defensible.

The block already separates the members visually: each opens with `/**`, closes with `*/`, and the
next member's block begins on the line after. A blank line on top of that doubles the vertical space
the declaration occupies and pushes a short interface past a screen for no gain in readability.
Without blocks, a blank line reads as a grouping (two clusters of members that belong together), and
a grouping is what a nested type or a second interface is for. The blank line states the group
without naming it, so nothing in the code can address what it implies.

```typescript
// Correct: the blocks mark the boundaries, and the declaration takes the space its members need.
export interface TabIndicatorPlacement {
  /**
   * The height of the tab the indicator covers, in pixels.
   */
  readonly height: number;
  /**
   * Whether the indicator slides across to this placement or appears at it.
   */
  readonly isSliding: boolean;
}

// Disallowed: the blank line separates what the blocks already separate.
export interface TabIndicatorPlacement {
  /**
   * The height of the tab the indicator covers, in pixels.
   */
  readonly height: number;

  /**
   * Whether the indicator slides across to this placement or appears at it.
   */
  readonly isSliding: boolean;
}
```

Nothing lints this. Prettier preserves an author's blank lines inside a declaration,
`@stylistic/lines-between-class-members` reaches class bodies and never type members, and no
`jsdoc/*` rule reads the line above a block: `jsdoc/lines-before-block` is configured at `lines: 0`
in `tooling/eslint/src/configs/base/jsdoc.mjs`, which requires nothing. The rule is applied while
writing, and the separators come out of a declaration that is already being edited.

## Applying the Convention

The rule governs new declarations and deliberate restructures. Parts of this repository predate it;
do not mass-edit existing types as a side effect of unrelated work. When a type is already being
edited, bring its properties into conformance as part of that change.

A contract named before the prefix rule is renamed when a change already edits it, never as a sweep.
Where it is part of a shared library's surface, the rename reaches every importer and is planned as
the change it is.
