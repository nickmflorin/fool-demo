---
description:
  'JSDoc on enums and their members, unions, primitive aliases, function types, utility types and
  type parameters'
paths:
  - '**/*.<typescript>'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
  text: ['jsdoc']
binds:
  contexts:
    - 'main'
    - 'prose-writer'
    - 'references-sweeper'
    - 'rules-condenser'
    - 'comment-judge'
    - 'jsdoc-rewriter'
    - 'prose-rewriter'
enforcement:
  - type: 'tool'
    by: ['eslint:jsdoc/informative-docs']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.jsdoc']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/types.md -->

# Types (code = `types`, path = `types`)

The thresholds (`name-gap`, `public-surface`, `why-bound`, `none`), the why radius (`repository`),
reach, the vantages and the why sources are defined in the
`code-quality/style/commenting/jsdoc/content` rule under "Thresholds, Reach and Vantage"; the
argument and the registry of every leaf are
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`.

This category files a type that is not a list of named members: an enum, a union, an alias of a
primitive, a named function signature, a generic utility, and the type parameters those declare. The
declaration is the whole of the type: there is no member list to document per member, and either no
body at all or a type expression standing where a body would. The block supplies the concept and
never the expression, which is directly below it.

- **The block on a type supplies the concept and never the expression, which is directly below it.**

Two kinds of declaration file elsewhere: an interface, an object type alias or a decorated class
(`record-types`), and a schema value from which a type is inferred (`values|schemas`).

## Enums (code = `enums`, path = `types|enums`)

An `enum` declaration and its members: the set as a whole, and each member of it.

### The Enum Itself (code = `self`, path = `types|enums|self`)

- **The what threshold is `public-surface`.** An enum is met by name in a signature or a switch, so
  a sentence saying what the set enumerates is worth writing without waiting for the name to fail.
- **The why radius is `repository` (the human procedure or product rule that fixes the size of the
  set, or the outside vocabulary the members mirror).**
- Reader: someone choosing the type by name (in a signature, a column definition, a switch) who has
  not read the member list.
- **The opening is the definition vantage, `Defines`.** An enum is something this code owns.
- **The block takes no tags in the ordinary case, and takes `{@link}` to the neighboring set where
  two are easily confused.**
- **Never write a block that lists the members.** The list is directly below, and a sentence per
  member belongs on the member.

```typescript
// Correct: what the set is the set of, and the human procedure that fixes its size, which is not
// recorded anywhere in code.
/**
 * Defines the directions a calibration can move a dimension score.
 *
 * A reviewer scoring a calibration is offered three answers and no fourth, so a new direction is a
 * change to how calibration is conducted before it is a change here.
 */
export enum CalibrationDirectionEnum {
  /* ... */
}
```

```typescript
// Disallowed: recites the members, which are directly below.
/**
 * Defines the calibration directions: up, down, and unchanged.
 */
export enum CalibrationDirectionEnum {
  /* ... */
}
```

### Enum Members (code = `members`, path = `types|enums|members`)

- **The what threshold is `name-gap`.** A member is read in a list beside its siblings, so it earns
  a sentence only where the name leaves something open: what state of the world it stands for, what
  distinguishes it from the sibling it is confused with.
- **The why radius is `repository`, rare on a member, and sourced outside the code where it exists
  at all.**
- Reader: someone at a use site (a comparison, a switch case) who has the member's name and nothing
  else.
- **The opening is the value vantage, a noun phrase completing "this member is".**
- **A member is read at a comparison or a switch and supplied by nobody, so `Indicates`,
  `Represents` and `Marks` are wrong.**
- **The block takes no tags.** The value is on the same line.
- **Never write a restatement of the name.** `The up direction.` on `Up` says what the name says,
  and is deleted rather than kept for consistency with its neighbors.

```typescript
// Correct: which member applies when the two obvious ones do not is what the names leave open.
export enum CalibrationDirectionEnum {
  Up = 'up',
  Down = 'down',
  /**
   * The direction recorded when the reviewer confirmed the existing score rather than moving it.
   */
  Unchanged = 'unchanged',
}
```

```typescript
// Disallowed: the sentence restates the member's name.
export enum CalibrationDirectionEnum {
  /**
   * The up direction.
   */
  Up = 'up',
}
```

## Unions (code = `unions`, path = `types|unions`)

- **The what threshold is `public-surface`.** A union is met by name, and the variant list shows the
  members without saying what they are the members of.
- **The why radius is `repository` (the product rule that closes the set, the outside vocabulary the
  literals mirror, or an order that is load-bearing when a union's order normally is not).**
- Reader: someone choosing the type by name, or switching over it, who has not read the variant
  list.
- **The opening is the definition vantage, `Defines`.**
- **The block takes no tags except `{@link}` to the discriminated record types where the union is
  over them.**
- **Never write a sentence per variant.** A variant is not an application, and prose enumerating the
  literals is the list directly below in a longer form.

```typescript
// Correct: what the set is the set of, and a rule of the product that the literals do not show — a
// union's order is normally meaningless, and here it is not.
/**
 * Defines the stages a sitting passes through from scheduling to archive.
 *
 * The literals are in lifecycle order and a sitting never returns to an earlier stage: an item who
 * reopens an archived sitting gets a new one.
 */
export type SittingStage = 'scheduled' | 'live' | 'aligning' | 'ready' | 'archived';
```

```typescript
// Disallowed: five clauses restating five literals.
/**
 * Defines the sitting stage: scheduled before it starts, live while it runs, aligning while the
 * transcript is processed, ready once it is, and archived after retention.
 */
export type SittingStage = 'scheduled' | 'live' | 'aligning' | 'ready' | 'archived';
```

## Primitive Aliases (code = `primitive-aliases`, path = `types|primitive-aliases`)

A primitive alias is an alias of a primitive (`type SubscriberId = string`) or one of its branded or
opaque forms.

- **The what threshold is `public-surface`, and the alias is the case where it pays most:** the
  declaration is indistinguishable from its primitive, so the sentence naming the value and its
  format or unit is the only thing separating them.
- **The why radius is `repository` (what system issues the value, and why it is not interchangeable
  with a look-alike alias).**
- Reader: someone meeting the alias in a signature, who sees a name and, on hover, the primitive
  beneath it.
- **The opening is the definition vantage, `Defines`.**
- **The block takes no tags.**
- **Never write a restatement of the primitive.** `A string.` on `type SubscriberId = string` is the
  hover text in worse form.

```typescript
// Correct: the format and the issuer are what the primitive leaves open.
/**
 * Defines a subscriber's identifier as the identity provider issues it: a UUID, stable across
 * re-authentication and never reused after deletion.
 */
export type SubscriberId = string;
```

```typescript
// Disallowed: restates the primitive.
/**
 * Defines a string identifying a subscriber.
 */
export type SubscriberId = string;
```

## Function Types (code = `function-types`, path = `types|function-types`)

A function type is a named function signature, such as
`type MomentListener = (moment: CapturedMoment) => void`, as opposed to a function, which has a
body, and a callback prop, which is a member.

- **The what threshold is `public-surface`.** The signature shows the parameters and the return and
  says nothing about when a call happens, which is what the sentence supplies.
- **The why radius is `repository` (an obligation on implementers sourced outside the code, such as
  that it must not throw, or that it may be called more than once for one event).**
- Reader: someone implementing the signature, or accepting one, who sees the parameter and return
  types and nothing about when a call happens.
- **The opening is the definition vantage, `Defines`, never the agent form a real function takes.**
- **The block takes no tags.**
- **`@param` and `@returns` are not written: the parameters and the return are the type expression,
  directly below.**
- **Never write a restatement of the signature.**
  `A function taking a moment and returning nothing.` is the type expression in prose.

```typescript
// Correct: when the listener is called, and an obligation on implementers, neither of which is in
// the signature.
/**
 * Defines the listener a capture session notifies for each moment as it is aligned.
 *
 * A listener may be called for the same moment more than once when alignment is revised, so it must
 * treat a repeated id as an update rather than a duplicate.
 */
export type MomentListener = (moment: AlignedMoment) => void;
```

```typescript
// Disallowed: the signature in prose.
/**
 * Defines a function that takes an aligned moment and returns nothing.
 */
export type MomentListener = (moment: AlignedMoment) => void;
```

## Utility Types (code = `utility-types`, path = `types|utility-types`)

A utility type is a generic type whose right-hand side is a type expression: mapped, conditional, or
a composition of built-in utilities. The expression computes a result, and the ban on narration
applies to it exactly as it applies to a function.

- **The what threshold is `public-surface`.** A utility is applied by name and its result is read on
  hover, so a sentence saying what it produces from its input is worth writing.
- **The why radius is `repository` (the mistake the utility exists to prevent, or the reason the
  obvious built-in was wrong in practice).** What the expression maps, excludes or distributes over
  is the expression, not a why.
- Reader: someone applying the utility by name, who sees the result type on hover and not the reason
  it takes the shape it does.
- **The opening is the agent vantage, as in `Maps`, `Extracts`, `Narrows`, `Resolves`.** A utility
  is the one type that acts, so it is written as a function is.
- **The block takes `@template`, one per type parameter whose intent the name and the constraint
  leave open, on the terms `docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md`
  sets.**
- **No tag other than `@template` is written on a utility type.**
- **Never write the expression in prose.** "Maps each key to its value wrapped in a promise" on a
  type whose right-hand side reads `{ [K in keyof T]: Promise<T[K]> }` is the how.

```typescript
// Correct: what the utility produces, and why the obvious built-in was not used.
/**
 * Extracts the keys of `T` whose values a form can bind to directly.
 *
 * A plain `keyof T` is wrong here because a nested object key binds through a sub-form, not an
 * input, and offering it to a field component produces a control that can never be filled.
 */
export type BindableKeys<T> = {
  [K in keyof T]: T[K] extends object ? never : K;
}[keyof T];
```

```typescript
// Disallowed: the conditional type in prose.
/**
 * Maps over the keys of T, keeps the key when its value is not an object, and indexes the result.
 */
export type BindableKeys<T> = {
  [K in keyof T]: T[K] extends object ? never : K;
}[keyof T];
```

## Type Parameters (code = `type-parameters`, path = `types|type-parameters`)

A type parameter is the parameter a generic type, function or class declares, such as the `T` in
`BindableKeys<T>`. It is a member of the declaration that introduces it, and it has no block of its
own.

- **The what threshold is `name-gap`.** A parameter is a part of the declaration that introduces it,
  so it earns a mention only where its name leaves something open: what it is expected to be
  instantiated with, a constraint the `extends` clause does not fully state.
- **The why radius is `repository`, and a parameter almost never carries one.** Where the constraint
  has a reason outside the code, that reason belongs to the declaring type's own block.
- Reader: someone instantiating the generic, who sees a single-letter name and a constraint.
- **The opening is the slot vantage (the reader supplies the parameter when they instantiate the
  generic), written as the `@template` tag's description.** The description is a phrase naming what
  the parameter is expected to be rather than a sentence about the declaration.
- **The block takes `@template`, one per parameter documented, placed after the description and
  before `@param` on the terms `docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md`
  sets.**
- **`@template` takes no brace-wrapped type, because the parameter is the type.**
- **Consistency is per block: if one parameter is documented, all of them are.**
- **Never write a description restating the constraint.** `@template T An object type.` on
  `T extends object` is the `extends` clause in tag form, and it fails `jsdoc/informative-docs` for
  the same reason a restating description fails on any other declaration.

```typescript
// Correct: what `TRow` is expected to be is what the constraint alone does not say, so the tag
// earns its place.
/**
 * Defines the columns a table renders for one kind of row.
 *
 * @template TRow
 *   The row as the loader returns it, not the entity it was built from — a column reads loader
 *   fields, and an entity field the loader did not select is not available to it.
 */
export type ColumnSet<TRow extends object> = ReadonlyArray<Column<TRow>>;
```

```typescript
// Disallowed: the description restates the constraint written two lines below it.
/**
 * Defines the columns a table renders for one kind of row.
 *
 * @template TRow An object type.
 */
export type ColumnSet<TRow extends object> = ReadonlyArray<Column<TRow>>;
```
