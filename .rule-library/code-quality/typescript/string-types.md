---
description:
  'A string is typed as the strings it can hold: a literal union for a finite set, a template
  literal type for a shape, a type composed from its parts for a derived name, and plain string only
  for free text'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.typing']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/string-types.md -->

# String Types

A string is typed as the strings it can hold: a path, an identifier, an event name, a key, a unit or
a status has a set or a shape, and the type states it. The type is chosen by what is known about the
value, strongest first:

| What is known about the value              | Its type                                    |
| ------------------------------------------ | ------------------------------------------- |
| It is one of a fixed set                   | A literal union, derived from its members   |
| It has a shape: a prefix, a suffix, a join | A template literal type                     |
| It is built from the members of other sets | A template literal type composed from those |
| Nothing: it is free text                   | `string`                                    |

How a fixed set is declared, with its type derived from one runtime array or enum, is
`docs/wiki/practices/code-quality/typescript/type-guards.md`. This rule covers the second and third
rows, and the line between them and `string`.

## A String With a Shape Is a Template Literal Type

Where every value of a string starts, ends or joins the same way, a template literal type states
that.

- **Type a string whose every value starts, ends or joins the same way as a template literal type.**

```typescript
// Disallowed: each is typed as any text, so a relative path, a bare number and a saved file's id
// all type-check where they are wrong.
const openRoute = (path: string): void => {
  /* ... */
};
type SidebarWidth = string;
type UnsavedFileId = string;

// Correct: the shape is the type, so `openRoute('settings')` fails to compile.
type AbsolutePath = `/${string}`;
type SidebarWidth = `${number}px` | `${number}rem`;
type UnsavedFileId = `pending-${string}`;

const openRoute = (path: AbsolutePath): void => {
  /* ... */
};
```

A slot takes a type, so a shape narrows as far as its parts are known: `${string}` where a part is
free, `${number}` where it is numeric, and a union where it is one of a set.

- **Narrow a shape as far as its parts are known: `${string}` where a part is free, `${number}`
  where it is numeric, and a union where it is one of a set.**

```typescript
type MomentKind = 'answer' | 'question';

// Correct: the kind is one of two and the rest is free, so the id's prefix is checked.
type MomentId = `${MomentKind}:${string}`;

// Disallowed: the kind slot is free text though the kinds are known, so `'comment:42'` compiles.
type MomentId = `${string}:${string}`;
```

## A Name Built From Parts Is Composed From Their Types

A string assembled from the members of other sets is typed by assembling it from their types, and a
mapped type over the result makes each combination a required key.

- **Type a string assembled from the members of other sets by assembling it from their types, and
  use a mapped type over the result so each combination is a required key.**

```typescript
type Action = 'Create' | 'Delete' | 'Update';
type Domain = 'Product' | 'User';

// Disallowed: the names are written out, so a third domain is three more lines someone has to
// remember, and a listener map keyed by `string` requires none of them.
type EventName = 'onCreateProduct' | 'onCreateUser' | 'onDeleteProduct' | 'onDeleteUser';
type EventListeners = Record<string, (event: DomainEvent) => void>;

// Correct: the names follow from the two sets, so adding a domain adds its three events, and every
// object of this type fails to compile until it handles them.
type EventName = `on${Action}${Domain}`;
type EventListeners = { readonly [E in EventName]: (event: DomainEvent) => void };
```

The intrinsic string types do the casing a naming convention needs, and a key remapped with `as`
derives one set of keys from another, so the two stay in step by construction:

- **Use the intrinsic string types for casing, and a key remapped with `as` to derive one set of
  keys from another, so the two stay in step by construction.**

```typescript
interface ProfileFields {
  readonly displayName: string;
  readonly timeZone: string;
}

// Correct: one handler per field, named from the field, with the field's own value type.
type ProfileChangeHandlers = {
  readonly [F in keyof ProfileFields as `on${Capitalize<F>}Change`]: (
    value: ProfileFields[F],
  ) => void;
};

// Disallowed: the same names by hand, which a renamed or added field leaves behind without an
// error.
interface ProfileChangeHandlers {
  readonly onDisplayNameChange: (value: string) => void;
  readonly onTimeZoneChange: (value: string) => void;
}
```

## A Runtime String Enters Through a Guard

A literal written in source is checked against a template literal type as it is written. A string
that arrives at run time (from a URL, a form, a file, a response) is a `string`, and it becomes the
narrow type through a guard that checks the shape, never through an assertion.

- **Bring a string that arrives at run time to the narrow type through a guard that checks the
  shape, never through an assertion.**

```typescript
// Correct: the guard performs the check the type describes.
const isAbsolutePath = (value: string): value is AbsolutePath => value.startsWith('/');

// Disallowed: the assertion claims the shape and checks nothing.
const path = searchParams.get('redirect') as AbsolutePath;
```

A format no pattern of slots can express (a UUID, a slug, an ISO date) is a branded type with its
guard, which `docs/wiki/practices/code-quality/typescript/type-guards.md` covers.

- **Type a format no pattern of slots can express (a UUID, a slug, an ISO date) as a branded type
  with its guard.**

## Two Kinds of Id Are Two Types

An identifier is typed for the thing it identifies. Where two kinds of id have different shapes, a
template literal type tells them apart. Where they do not, each is a branded type.

- **Type an identifier for the thing it identifies.**
- **Tell two kinds of id of different shapes apart with a template literal type, and give two kinds
  of id of the same shape a branded type each.**

```typescript
// Disallowed: both ids are `string`, so the call below compiles and loads no order.
const loadItem = (id: string): Promise<Item> => {
  /* ... */
};
const loadOrder = (id: string): Promise<Order> => {
  /* ... */
};
loadOrder(item.id);

// Correct: each id is its own type, and `loadOrder(item.id)` is an error.
declare const itemIdBrand: unique symbol;
declare const orderIdBrand: unique symbol;

type ItemId = { readonly [itemIdBrand]: true } & string;
type OrderId = { readonly [orderIdBrand]: true } & string;

const loadItem = (id: ItemId): Promise<Item> => {
  /* ... */
};
const loadOrder = (id: OrderId): Promise<Order> => {
  /* ... */
};
```

The brand is declared with a `unique symbol`, the form
`docs/wiki/practices/code-quality/typescript/type-guards.md` fixes, and a value becomes the branded
type where it enters the program: the schema that parses a row or a response produces it, so no call
site asserts one.

- **Declare a brand with a `unique symbol`, and produce the branded value where it enters the
  program, through the schema that parses the row or response, so no call site asserts one.**

## Where `string` Is Right

Three cases keep the plain type, and outside them `string` is a widening under
`docs/wiki/practices/code-quality/typescript/type-widening.md`:

- **Use plain `string` for free text: a message, a display name, a search query, anything a person
  typed.**
- **Use plain `string` for a value this code forwards and decides nothing from, which keeps its
  source's type, per `docs/wiki/practices/code-quality/typescript/type-widening.md`.**
- **Use plain `string` for a composition too large to state: a template over several large unions
  multiplies, and the compiler refuses a union past one hundred thousand members.**
- **Compose the parts consumers branch on, and leave the rest a `${string}` slot.**

A record keyed by a template literal type with a `${string}` or `${number}` slot has no finite key
set, so it is declared `Partial`, per
`docs/wiki/practices/code-quality/typescript/indexed-access.md`.

- **Declare a record keyed by a template literal type with a `${string}` or `${number}` slot as
  `Partial`, per `docs/wiki/practices/code-quality/typescript/indexed-access.md`.**

## Applying the Convention

- **The change that narrows a `string` also updates every caller of its declaration.**
