<!-- Rule-sync: 942d36178f91 -->

# String Types

A string is typed as the strings it can hold: a literal union for a finite set, a template literal
type for a shape, a type composed from its parts for a derived name, and plain `string` only for
free text.

## Content

`string` is the type most often written and least often meant. It says a value is any text at all,
which is true of a message, a name or something a person typed, and false of nearly everything else
a program passes around as a string: a path, an identifier, an event name, a key, a unit, a status.
Each of those has a set or a shape. Typed as `string`, the set or the shape lives in the heads of
the people who wrote the producers, and every consumer either trusts it or re-checks it.

The type system can hold most of it. A finite set is a literal union. A shape is a template literal
type, which checks a prefix, a suffix or a join at compile time. A name built from other names is a
template composed from their types, which enumerates every combination and keeps the result in step
with its parts. What each buys is the same thing the rest of this module is after: a mistake becomes
a compile error at the line that made it, and a consumer stops needing a check, a fallback or a
comment to be sure of what it was handed.

### What Belongs Here

This page sets when a string takes a template literal type, how a derived name is composed from the
types of its parts, how a runtime string enters a narrow string type, and where plain `string` is
correct. It does not reach a test file: a `*.test.*` or `*.spec.*` file is outside it.

### What Does Not

Three neighboring subjects have pages of their own:

- **How a finite set is declared and its union derived**: [Type Guards](./type-guards.md)
- **The general rule against a type wider than its value, which this page applies to strings**:
  [Type Widening](./type-widening.md)
- **A branded type for a format no pattern expresses**: [Type Guards](./type-guards.md)

## The Type Follows What Is Known About the Value

The type is chosen by what is known about the value, strongest first:

| What is known about the value              | Its type                                    |
| ------------------------------------------ | ------------------------------------------- |
| It is one of a fixed set                   | A literal union, derived from its members   |
| It has a shape: a prefix, a suffix, a join | A template literal type                     |
| It is built from the members of other sets | A template literal type composed from those |
| Nothing: it is free text                   | `string`                                    |

[Type Guards](./type-guards.md) covers the first row. This page covers the two beneath it, and the
line between them and `string`.

## A String With a Shape Is a Template Literal Type

Where every value of a string starts, ends or joins the same way, a template literal type states
that, and the compiler holds every producer and consumer to it.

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

The shape does not have to say everything to be worth stating. `` `/${string}` `` admits `//` and
says nothing about what follows the slash, and it still turns the commonest mistake with a path, a
relative one where an absolute one was expected, into a compile error. A partial shape is a real
check; the alternative being compared is `string`, which checks nothing.

A slot takes a type, so a shape narrows as far as its parts are known: `${string}` where a part is
free, `${number}` where it is numeric, and a union where it is one of a set.

```typescript
type MomentKind = 'answer' | 'question';

// Correct: the kind is one of two and the rest is free, so the id's prefix is checked.
type MomentId = `${MomentKind}:${string}`;

// Disallowed: the kind slot is free text though the kinds are known, so `'comment:42'` compiles.
type MomentId = `${string}:${string}`;
```

## A Name Built From Parts Is Composed From Their Types

A string assembled from the members of other sets is typed by assembling it from their types. The
composed type is every combination and nothing else, and a mapped type over it makes each
combination a required key.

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

The hand-written list in the first form already carries the defect it invites: six names follow from
three actions and two domains, and it holds four. Nothing reports the two that are missing, because
a list of literals is its own source of truth. The composed form has no list to fall behind.

The intrinsic string types (`Capitalize`, `Uncapitalize`, `Uppercase`, `Lowercase`) do the casing a
naming convention needs, and a key remapped with `as` derives one set of keys from another, so the
two stay in step by construction:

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
[Type Coercion](./type-coercion.md) is the general rule; a narrow string type is where it is most
tempting to break, because the assertion is one word and the value "is obviously" a path.

```typescript
// Correct: the guard performs the check the type describes.
const isAbsolutePath = (value: string): value is AbsolutePath => value.startsWith('/');

// Disallowed: the assertion claims the shape and checks nothing.
const path = searchParams.get('redirect') as AbsolutePath;
```

A template literal type describes a shape visible in the string. A format no pattern of slots can
express (a UUID, a slug, an ISO date) is a branded type with its guard, which
[Type Guards](./type-guards.md) covers. The two are the same idea at different strengths: a template
type is checked structurally, for free, wherever a literal is written, and a brand is checked only
where its guard runs.

## Two Kinds of Id Are Two Types

An identifier is typed for the thing it identifies. Two ids that are both `string` are
interchangeable to the compiler, so passing one where the other belongs compiles and fails at run
time as a lookup that finds nothing, which reads as missing data and gets debugged as that. Where
the ids have different shapes, a template literal type tells them apart. Where they do not, each is
a branded type.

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

The brand is declared with a `unique symbol`, the form [Type Guards](./type-guards.md) fixes, and it
costs nothing at run time. A value becomes the branded type where it enters the program: the schema
that parses a row or a response produces it, so no call site asserts one. Two ids of one type are
the same defect [Function Signatures](./function-signatures.md) closes for two positional parameters
of one type, carried across function boundaries.

## Where `string` Is Right

Three cases keep the plain type, and outside them `string` is a widening under
[Type Widening](./type-widening.md):

- **Free text**: a message, a display name, a search query, anything a person typed
- **A value this code forwards and decides nothing from** keeps its source's type, per
  [Type Widening](./type-widening.md)
- **A composition too large to state**: a template over several large unions multiplies, and the
  compiler refuses a union past 100,000 members. Compose the parts consumers branch on, and leave
  the rest a `${string}` slot.

A record keyed by a template literal type with a `${string}` or `${number}` slot has no finite key
set, so it is declared `Partial`, per [Indexed Access](./indexed-access.md).

## Applying the Convention

This governs new declarations and deliberate rewrites. A `string` already in the tree is narrowed
when a change is already touching the declaration and its callers; do not sweep for them as a side
effect of unrelated work, because each narrowing reaches every caller.
