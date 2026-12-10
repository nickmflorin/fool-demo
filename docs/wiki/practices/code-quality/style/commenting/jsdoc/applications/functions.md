<!-- Rule-sync: d8aef0bb7c12 -->

# Functions (code = `functions`, path = `functions`)

This category files a function declaration, an arrow function bound to a name, and the special
shapes a function can take: a type guard, a hook, an export whose name a framework dictates, an
overload set. What unites them is a body. A function's block sits directly above the lines that
implement it, so any sentence describing the mechanism competes with the real thing and loses; that
competition is what makes narration worthless here and is why no function on this page takes the
`name-gap` trigger. The one `name-gap` leaf on the page is `functions|parameters-return`, whose tags
are members of a signature rather than functions. The rule does not reach a test file: a `*.test.*`
or `*.spec.*` file is outside it.

Reach divides this page more sharply than any other, which is why four of its six leaves split. An
exported function is read at import sites by someone who sees the signature and nothing else, so a
what is worth writing on its own. A module-local helper is read by someone who can see its body, so
the same what buys nothing and only a why survives.

The thresholds each leaf states (`name-gap`, `public-surface`, `why-bound`) and the why radius
(`repository`) are defined in [Two Thresholds, Not One](./index.md#two-thresholds-not-one), reach in
[Reach Is a Leaf, Not a Modifier](./index.md#reach-is-a-leaf-not-a-modifier), and the vantages an
opening is written from in
[The Opening Follows the Vantage](./index.md#the-opening-follows-the-vantage).

Four neighboring kinds of declaration are filed elsewhere:

- **A function returning JSX or typed as a component**: `components`
- **A method on a class**: `classes|methods`
- **A method on an interface**: `record-types|behavioral-contracts|methods`
- **A named function type with no body**: `types|function-types`

## Plain Functions (code = `plain`, path = `functions|plain`)

Both reaches share their opening, their tags and their prohibition. The **agent** vantage applies at
either: a predicate whose subject is the function, such as `Loads`, `Sorts`, `Parses` or `Builds`.
The verb is what separates a function that loads a journey from one that formats or caches it, and
`A function that loads…` classifies the syntax the reader is looking at. `@param`, `@returns` and
`@throws` follow the terms [Format](../format.md) sets, with their content at
`functions|parameters-return`. And at either reach the body is never put into prose: a sentence
saying what the function calls, what it iterates or what it returns in each branch is derivable from
the lines beneath it, it buys the reader nothing they did not already have, and it costs the
maintenance of a second description that drifts from the first.

Where a why exists at either reach, the block still opens with the what, because a reason means
nothing to a reader who does not yet know what the thing is, and a block opening with "Because the
roster ships names with diacritics…" forces them to read to the end and work backwards.

### Exposed Plain Functions (code = `exposed`, path = `functions|plain|exposed`)

- **What**: `public-surface`. An importer has the signature and no body, so a sentence saying what
  the function does is worth writing even where the name is good.
- **Why**: `repository`: a constraint an external system imposes, a fact about the data in
  production, a failure the obvious implementation produced. An edge case the body handles is the
  body, and a why about one parameter belongs on that parameter's `@param`.
- **Reader**: someone at an import site with the signature and nothing else
- **Opening**, **Tags**, **Never**: as above

### Internal Plain Functions (code = `internal`, path = `functions|plain|internal`)

- **What**: `why-bound`. A helper nothing consumes beyond its own module is read by someone who can
  see its body, so telling them what it does buys nothing they did not already have.
- **Why**: `repository`, and it is the whole justification for the block.
- **Reader**: someone already in the file, who can see the body directly beneath the block
- **Opening**, **Tags**, **Never**: as above

```typescript
// Correct: the signature does not say which of several plausible orderings applies, so the what
// alone earns the block.
/**
 * Loads the calling subscriber's saved responses, newest first.
 */
export const loadSavedResponses = async (subscriberId: string): Promise<SavedResponse[]> => {
  /* ... */
};
```

```typescript
// Disallowed: the same function with its body in prose (the query and its ordering), where the
// what alone was enough.
/**
 * Loads the saved responses by querying the store for the subscriber's rows and sorting them by
 * creation date, descending.
 */
export const loadSavedResponses = async (subscriberId: string): Promise<SavedResponse[]> => {
  /* ... */
};
```

```typescript
// Disallowed: an internal helper documented with what it plainly does, which the name already says.
/**
 * Sorts the roster by the item's display name.
 */
const sortRoster = (roster: Item[]): Item[] => [...roster].sort(byDisplayName);
```

```typescript
// Correct: the same helper, where a why exists, with the what opening the block and the why after.
/**
 * Sorts the roster by the item's display name.
 *
 * The comparison is locale-aware because the roster ships with names carrying diacritics, and a
 * codepoint sort files them after `Z` — visible to the reader as a handful of larder stranded at
 * the bottom of an otherwise alphabetical list.
 */
const sortRoster = (roster: Item[]): Item[] => [...roster].sort(byLocaleDisplayName);
```

## Type Guards and Assertion Functions (code = `type-guards-assertions`, path = `functions|type-guards-assertions`)

A type guard is a function whose return type is a predicate, such as `value is CapturedMoment`, and
an assertion function is one whose return type is an assertion, such as
`asserts value is CapturedMoment`. The signature already says what the function narrows to, and the
body says what it checks; neither says where the value comes from or why it can be trusted as far as
the guard trusts it.

The what is already in the signature at either reach (the predicate type names what the function
narrows to), so what carries the block is the why, and the why is the same at both: where the input
comes from and what that source guarantees, which is knowledge about a system rather than about this
body.

Both reaches take the **agent** vantage: `Narrows` for a guard, `Asserts` for an assertion.
`A type guard that narrows…` is equally correct: guard is a role the `value is T` return
under-states, not a syntactic kind, so it may open the sentence. `@throws` names the error an
assertion raises; `@returns` is not written on a guard, because the predicate type is the return and
"true when the value is a moment" restates it. And neither reach puts the checks into prose, in any
register: "Checks that `kind` is a string and `id` is present" is the body one line down, and "only
the discriminant is checked" is the same sentence wearing a why's clothes.

### Exposed Guards and Assertions (code = `exposed`, path = `functions|type-guards-assertions|exposed`)

- **What**: `public-surface`. A caller has the predicate type and no body, and what they most need
  is how far the narrowing may be trusted.
- **Why**: `repository`, as above
- **Reader**: a caller relying on the narrowing, who sees the predicate type and assumes it is fully
  verified
- **Opening**, **Tags**, **Never**: as above

### Internal Guards and Assertions (code = `internal`, path = `functions|type-guards-assertions|internal`)

- **What**: `why-bound`. The body is in front of the reader, so a sentence describing the narrowing
  restates the predicate type they can already see.
- **Why**: `repository`, as above, and it is the whole justification for the block.
- **Reader**: someone already in the file, with the checks directly beneath the block
- **Opening**, **Tags**, **Never**: as above

```typescript
// Correct: the transport's delivery guarantees come from the room provider, not from any code in
// this repository, and they are what decides how far the narrowing may be trusted.
/**
 * Narrows an unknown payload to a {@link CapturedMoment}.
 *
 * Payloads cross the room's data channel, which delivers at most once and silently drops a frame
 * over its size limit, so a well-formed payload is evidence of a moment and never of a whole one.
 */
export const isCapturedMoment = (value: unknown): value is CapturedMoment => {
  /* ... */
};
```

```typescript
// Disallowed: the predicate type restated, then the body in prose.
/**
 * Returns true when the value is a captured moment. Checks that the value is an object with a
 * `kind` of `'speech'` and a string `id`.
 */
export const isCapturedMoment = (value: unknown): value is CapturedMoment => {
  /* ... */
};
```

## Hooks (code = `hooks`, path = `functions|hooks`)

A React hook is a function named `use…` that calls other hooks. It is a function with a body, and it
is filed separately because the temptation is specific to hooks: to describe when it re-runs, what
it subscribes to, whether its return is stable. All of that is the body, and none of it is a why.

The why is the same at both reaches: the product decision behind a cadence, the platform constraint
that forced a subscription, the failure a naive version produced. So is the **agent** vantage
(`Tracks`, `Manages`, `Subscribes`, `Derives`), and so are the tags, `@param` and `@returns` on the
same all-or-none terms a plain function takes: where one parameter is documented, every parameter
is. `A hook that manages…` is equally correct at either reach: `hook` names a contract with React's
render lifecycle rather than a declaration form, so it may open the sentence.

Neither reach puts the effects or the re-render behavior into prose. "Sets up an interval in an
effect and clears it on unmount" is the body; "re-renders the caller once per second" is the same
body summarized, and a caller who wants to know reads it.

### Exposed Hooks (code = `exposed`, path = `functions|hooks|exposed`)

- **What**: `public-surface`. A component author calling the hook has the signature and nothing
  else, and none of the effects or subscriptions inside it.
- **Why**: `repository`, as above
- **Reader**: a component author calling the hook from another module
- **Opening**, **Tags**, **Never**: as above

### Internal Hooks (code = `internal`, path = `functions|hooks|internal`)

- **What**: `why-bound`. A hook declared beside the single component that uses it is read with its
  body in view.
- **Why**: `repository`, as above, and it is the whole justification for the block.
- **Reader**: the author of the one component beneath it
- **Opening**, **Tags**, **Never**: as above

```typescript
// Correct: the cadence is a product decision about what the item sees, which no line of the body
// records.
/**
 * Tracks the elapsed time of a live sitting.
 *
 * An item has two clocks in view during a sitting and they may not be seen to disagree, which
 * fixes the cadence at a second rather than at the finest tick the timestamps would allow.
 */
export const useSittingClock = (sitting: Sitting): number => {
  /* ... */
};
```

```typescript
// Disallowed: the implementation in prose.
/**
 * Returns the elapsed milliseconds. Uses an interval effect that updates state every second and
 * clears itself when the sitting ends or the component unmounts.
 */
export const useSittingClock = (sitting: Sitting): number => {
  /* ... */
};
```

## Framework Contract Exports (code = `framework-contract-exports`, path = `functions|framework-contract-exports`)

A framework contract export is a function whose name and signature a framework dictates: a route
module's `loader`, `action` or `meta`, a NestJS lifecycle method such as `onModuleInit`, a test
runner's setup hook. The framework fixes what the function is, so the what is never in question and
a block exists only for a why.

- **What**: `why-bound`. The framework fixes the name and the signature, so the what is never in
  question and a sentence supplying it says what every loader does.
- **Why**: `repository`: what this instance deliberately does not do and the outside reason, or why
  a lifecycle hook runs work that looks like it belongs elsewhere
- **Reader**: someone opening the module who already knows what a loader is, and wants to know what
  this one does differently
- **Opening**: the **agent** vantage, as on any function, but the sentence names what is particular
  to this instance, never the framework's job.
- **Tags**: none by default. `@param` on a loader documents an argument the framework typed and
  every reader knows.
- **Never**: the framework's contract restated. `Loads the data for the route.` says what every
  loader does.

```typescript
// Disallowed: the framework fixes what a loader is, and the sentence says only that.
/**
 * Loads the data for the sitting route.
 */
export const loader = async ({ params }: Route.LoaderArgs) => {
  /* ... */
};
```

```typescript
// Correct: how long a real sitting runs is a fact about how the product is used, and it is what
// rules out waiting for a complete transcript.
/**
 * Loads the sitting's summary without its transcript.
 *
 * A sitting runs until the item closes the room, which has reached six hours in practice, so
 * nothing that waits on the whole transcript can render inside a request.
 */
export const loader = async ({ params }: Route.LoaderArgs) => {
  /* ... */
};
```

## Overloads (code = `overloads`, path = `functions|overloads`)

An overloaded function has several signatures a caller can see, and one implementation signature
that they do not call.

**The core block goes on the implementation signature.** That placement is decided by what tooling
surfaces rather than by which signature a caller picks: the implementation's block is the one hover
shows, so a set whose documentation lives only on the overloads reads as undocumented at every call
site. This inverts the intuition: the signature nobody calls is the one that carries the
description.

An overload signature takes a block of its own only where **that signature** needs something the
core block cannot say: which of two similar inputs it accepts, a constraint that applies to one form
and not the others. Those are additions to the core block rather than replacements for it, and an
overload with nothing specific to say carries nothing.

The thresholds below apply to the implementation's block. Both reaches take the **agent** vantage,
as on a plain function. `@param` and `@returns` follow the all-or-none terms, and a block above the
first overload narrating the dispatch is never written: "if given a string, …; if given a slug, …"
is the overload list in prose, and the list is directly below.

### Exposed Overloads (code = `exposed`, path = `functions|overloads|exposed`)

- **What**: `public-surface`, per overload. A caller choosing between them sees the list on hover
  and no body at all.
- **Why**: `repository`, as above
- **Reader**: a caller choosing between the overloads, who sees them listed on hover
- **Opening**, **Tags**, **Never**: as above

### Internal Overloads (code = `internal`, path = `functions|overloads|internal`)

- **What**: `why-bound`, per overload. A module-local overload set is read with the implementation
  directly beneath it.
- **Why**: `repository`, as above, and it is the whole justification for the block.
- **Reader**: someone already in the file
- **Opening**, **Tags**, **Never**: as above

```typescript
// Correct: the implementation carries the description, because that is the block hover surfaces.
// The slug overload adds what is particular to it; the id overload has nothing to add and is bare.
export function resolveItem(id: string): Promise<Item>;
/**
 * The slug is the one in the item's public URL, which is stable across a rename.
 */
export function resolveItem(slug: ItemSlug): Promise<Item>;
/**
 * Resolves an item by id or by public slug.
 *
 * @param {string | ItemSlug} key The item's id, or the slug from its public URL.
 *
 * @returns {Promise<Item>} The item.
 */
export function resolveItem(key: string | ItemSlug): Promise<Item> {
  /* ... */
}
```

```typescript
// Disallowed: the description lives only on the overloads, so a call site hovering the function
// finds the implementation's block, which is not there.
/**
 * Resolves an item by id.
 */
export function resolveItem(id: string): Promise<Item>;
/**
 * Resolves an item by slug, as it appears in a public URL.
 */
export function resolveItem(slug: ItemSlug): Promise<Item>;
export function resolveItem(key: string | ItemSlug): Promise<Item> {
  /* ... */
}
```

```typescript
// Disallowed: the block is in the right place and narrates the dispatch, which the two signatures
// directly above it already state.
export function resolveItem(id: string): Promise<Item>;
export function resolveItem(slug: ItemSlug): Promise<Item>;
/**
 * Resolves an item. If given a string, looks it up by id; if given a slug, looks it up by slug.
 */
export function resolveItem(key: string | ItemSlug): Promise<Item> {
  /* ... */
}
```

## Parameters and Return (code = `parameters-return`, path = `functions|parameters-return`)

This leaf is the `@param`, `@returns` and `@throws` tags on any function or method. Each is a member
of the signature (a name and a type) and takes the member's bar, inside the shape
[Format](../format.md) fixes.

- **What**: `name-gap`. A tag is a part of the signature, met in a list the reader is scanning, so
  it earns a sentence only where the name and the type leave something open: the unit, what `null`
  means on return, which error is thrown for which input. Where the name and type say it all, the
  tag is omitted, and if one parameter is documented, all of them are.
- **Why**: `repository`. A constraint on one argument or on the return that comes from outside the
  code (the domains a mail provider accepts, the unit an external API fixes, the condition an
  outside system raises an error under) belongs on that tag rather than in the description's second
  paragraph, which is the granularity rule in [Applications](./index.md). A `@throws` condition the
  body decides is the body, and a description of how the return is computed is the how.
- **Reader**: a caller at a call site, hovering the function, who has the parameter's name and type
  and nothing else
- **Opening**: two vantages, one per tag. `@param` is a **slot** (the caller supplies the argument),
  so `The user's first name.` and `Defines the domain the address is created under.` are both
  correct. `@returns` is a **value** the caller receives, so it takes the noun phrase alone:
  `The constructed email address.`
- **Tags**: this leaf is the tags. A brace-wrapped `{Type}` on every `@param` and `@returns`
  written, no hyphen before the description, and the order [Format](../format.md) sets.
- **Never**: the name and type restated. `@param {string} id The id.` says what the signature says;
  and `@param` on a component documents a props object the reader is already looking at.

```typescript
// Correct: which domains are acceptable is a constraint of the mail provider, which neither the
// name nor the type carries; every parameter is documented because one is.
/**
 * Constructs the email address for a new user on signup.
 *
 * @param {string} firstName The user's first name, as entered on the signup form.
 * @param {string} domain
 *   The email domain the address is created under, which the mail provider must already have
 *   verified.
 *
 * @returns {string} The constructed email address.
 */
export const buildSignupEmail = (firstName: string, domain: string): string => {
  /* ... */
};
```

```typescript
// Disallowed: each tag restates its parameter's name, and the return tag restates the return type.
/**
 * Constructs the email address for a new user on signup.
 *
 * @param {string} firstName The first name.
 * @param {string} domain The domain.
 *
 * @returns {string} A string.
 */
export const buildSignupEmail = (firstName: string, domain: string): string => {
  /* ... */
};
```
