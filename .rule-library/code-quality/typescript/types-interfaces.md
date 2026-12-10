---
description:
  'interface for props, implements clauses and parameter objects; type when an index signature is
  needed; a contract a class implements is named I plus the class; readonly on every declared
  property'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.typing', 'simplicity.naming']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/types-interfaces.md -->

# Types and Interfaces

Every property declared on a type or an interface carries the `readonly` modifier:

```typescript
interface ProfileCardProps {
  readonly name: string;
  readonly photoUrl?: string;
  readonly onSelect?: (id: string) => void;
}
```

The modifier applies to every named object type declaration (props interfaces, model types, options
objects, action results and configuration shapes) and to generated code.

## Choosing Between Them

Declare an `interface` for object shapes by default:

- **Declare an `interface` for every component props declaration.**
- **Declare an `interface` for the contract a class declares with `implements`.**
- **Declare an `interface` for the shape a function destructures from a single options argument.**

Declare a `type` when the shape needs an **index signature**, written or inferred: a type alias has
an implicit index signature and an interface does not, so only the alias is assignable where a
`Record` is expected. Switching an interface to a type alias to satisfy a `Record` constraint is the
correct fix.

- **Declare a `type` when the shape needs an index signature, written or inferred.**
- **Switch an interface to a type alias to satisfy a `Record` constraint.**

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

Also declare a `type` where an interface cannot express the shape at all: a union, a tuple, a mapped
or conditional type, or an alias of a primitive or function type.

- **Declare a `type` where an interface cannot express the shape at all: a union, a tuple, a mapped
  or conditional type, or an alias of a primitive or function type.**

## A Class's Contract Is Named `I` Plus the Class

An interface written as the contract a class implements (the type a consumer depends on, so that
another implementation can be handed in its place) takes the class's name with an `I` in front. The
class keeps the plain name, and the consumer's field, parameter or property names the contract:

- **Name an interface written as the contract a class implements with an `I` in front of the class's
  name.**
- **Keep the plain name on the class, and have the consumer's field, parameter or property name the
  contract.**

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

Where several classes implement one contract and none of them is named for it, the contract takes
`I` plus the role they share:

- **Name a contract several classes implement, none of them named for it, `I` plus the role they
  share.**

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

The prefix belongs to a contract a class implements and to nothing else. A props interface, a data
shape, an options object and every other interface no class `implements` keeps its plain name. The
prefix departs from TypeScript's own guidance, which discourages it.

- **Use the `I` prefix only on a contract a class implements; a props interface, a data shape, an
  options object and every other interface no class `implements` keeps its plain name.**

## The Modifier Governs the Key, Not the Value

`readonly` means the property cannot be reassigned. It does not require the value type to be made
immutable.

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

`readonly series: number[]` is complete as written. Whether the array should also be
`readonly number[]`, or a nested object wrapped in `Readonly<...>`, is a separate decision made on
the merits of that value.

- **Put `readonly` on the property, and never make the value readonly in place of the key.**

## Omitting `readonly`

Omit it only for a property genuinely assigned after construction (an accumulator, a builder
assembled across several statements). Omit it on exactly those properties, never across the whole
type.

- **Omit `readonly` only for a property genuinely assigned after construction (an accumulator, a
  builder assembled across several statements).**
- **Omit `readonly` on exactly those properties, never across the whole type.**

Never remove an existing `readonly` to make code compile or to silence a type error. The error
reports a write to a shape declared not to be written, and the fix belongs at the write: copy with a
spread, build the object in one expression, or introduce a deliberately mutable local type.

- **Never remove an existing `readonly` to make code compile or to silence a type error.** The error
  reports a write to a shape declared not to be written, and the fix belongs at the write: copy with
  a spread, build the object in one expression, or introduce a deliberately mutable local type.

## No Blank Line Between Members

The members of an interface, a type literal or an object literal are never separated by blank lines,
including when each carries its own JSDoc block. A grouping is what a nested type or a second
interface is for.

- **Never separate the members of an interface, a type literal or an object literal with blank
  lines, including when each carries its own JSDoc block.**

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

Nothing lints the blank-line ban, so it is applied while writing, and the separators come out of a
declaration that is already being edited.

## Applying the Convention

Renaming a contract named before the prefix rule reaches every importer where the contract is part
of a shared library's surface.
