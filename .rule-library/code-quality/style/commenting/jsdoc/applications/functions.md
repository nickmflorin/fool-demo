---
description:
  'JSDoc on plain functions, type guards and assertions, hooks, framework-contract exports,
  overloads, and the parameter and return tags'
paths:
  - '**/*.<js-ts>'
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
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.jsdoc']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/functions.md -->

# Functions (code = `functions`, path = `functions`)

The thresholds (`name-gap`, `public-surface`, `why-bound`, `none`), the why radius (`repository`),
reach, the vantages and the why sources are defined in the
`code-quality/style/commenting/jsdoc/content` rule under "Thresholds, Reach and Vantage"; the
argument and the registry of every leaf are
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`.

This page covers a function declaration, an arrow function bound to a name, and the special shapes a
function can take: a type guard, a hook, an export whose name a framework dictates, an overload set.
No function on this page takes the `name-gap` trigger; the one leaf that does,
`functions|parameters-return`, governs a signature's tags. An exported function is read with the
signature and no body, so a what is worth writing; a module-local helper is read with its body in
view, so only a why survives.

This page leaves out four neighboring kinds of declaration:

- A function returning JSX or typed as a component is `components`.
- A method on a class is `classes|methods`.
- A method on an interface is `record-types|behavioral-contracts|methods`.
- A named function type with no body is `types|function-types`.

## Plain Functions (code = `plain`, path = `functions|plain`)

Both reaches share their opening, their tags and their prohibition:

- **The opening is the agent vantage, a predicate whose subject is the function (`Loads`, `Sorts`,
  `Parses`, `Builds`), never `A function that loads…`.**
- **Where a why exists, the block still opens with the what.**
- **The tags `@param`, `@returns` and `@throws` follow the terms
  `docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md` sets, with their content at
  `functions|parameters-return`.**
- **Never write the body in prose (what the function calls, iterates or returns in each branch).**

### Exposed Plain Functions (code = `exposed`, path = `functions|plain|exposed`)

- **The what threshold is `public-surface`.** An importer has the signature and no body, so a
  sentence saying what the function does is worth writing even where the name is good.
- **The why radius is `repository` (a constraint an external system imposes, a fact about the data
  in production, a failure the obvious implementation produced).** An edge case the body handles is
  the body, and a why about one parameter belongs on that parameter's `@param`.
- Reader: someone at an import site with the signature and nothing else
- **The opening, the tags and the prohibition are as above.**

### Internal Plain Functions (code = `internal`, path = `functions|plain|internal`)

- **The what threshold is `why-bound`.** A helper nothing consumes beyond its own module is read by
  someone who can see its body, so telling them what it does buys nothing they did not already have.
- **The why radius is `repository`, and it is the whole justification for the block.**
- Reader: someone already in the file, who can see the body directly beneath the block
- **The opening, the tags and the prohibition are as above.**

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

This section covers a function whose return type is a predicate, `value is CapturedMoment`, or an
assertion, `asserts value is CapturedMoment`. The signature carries the what at either reach, so the
block carries the why, which is the same at both: where the input comes from and what that source
guarantees.

- **The block on a guard or an assertion carries the why, which is the same at both reaches: where
  the input comes from and what that source guarantees.**

Both reaches share these terms:

- **The opening is the agent vantage, `Narrows` for a guard and `Asserts` for an assertion.**
  `A type guard that narrows…` is equally correct.
- **The `@throws` tag names the error an assertion raises.**
- **`@returns` is never written on a guard.**
- **Never write the checks in prose, in any register.** "Checks that `kind` is a string" and "only
  the discriminant is checked" are both the body.

### Exposed Guards and Assertions (code = `exposed`, path = `functions|type-guards-assertions|exposed`)

- **The what threshold is `public-surface`.** A caller has the predicate type and no body, and what
  they most need is how far the narrowing may be trusted.
- **The why radius is `repository`, as above.**
- Reader: a caller relying on the narrowing, who sees the predicate type and assumes it is fully
  verified
- **The opening, the tags and the prohibition are as above.**

### Internal Guards and Assertions (code = `internal`, path = `functions|type-guards-assertions|internal`)

- **The what threshold is `why-bound`.** The body is in front of the reader, so a sentence
  describing the narrowing restates the predicate type they can already see.
- **The why radius is `repository`, as above, and it is the whole justification for the block.**
- Reader: someone already in the file, with the checks directly beneath the block
- **The opening, the tags and the prohibition are as above.**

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

This section covers a React hook: a function named `use…` that calls other hooks. Both reaches share
these terms:

- **The why comes from the product decision behind a cadence, the platform constraint that forced a
  subscription, the failure a naive version produced.**
- **The opening is the agent vantage (`Tracks`, `Manages`, `Subscribes`, `Derives`).**
  `A hook that manages…` is equally correct.
- **The tags are `@param` and `@returns`, on the same all-or-none terms a plain function takes.**
- **Never write the effects or the re-render behavior in prose.** "Sets up an interval in an effect
  and clears it on unmount" and "re-renders the caller once per second" are both the body.

### Exposed Hooks (code = `exposed`, path = `functions|hooks|exposed`)

- **The what threshold is `public-surface`.** A component author calling the hook has the signature
  and nothing else, and none of the effects or subscriptions inside it.
- **The why radius is `repository`, as above.**
- Reader: a component author calling the hook from another module
- **The opening, the tags and the prohibition are as above.**

### Internal Hooks (code = `internal`, path = `functions|hooks|internal`)

- **The what threshold is `why-bound`.** A hook declared beside the single component that uses it is
  read with its body in view.
- **The why radius is `repository`, as above, and it is the whole justification for the block.**
- Reader: the author of the one component beneath it
- **The opening, the tags and the prohibition are as above.**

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

This section covers a function whose name and signature a framework dictates: a route module's
`loader`, `action` or `meta`, a NestJS lifecycle method such as `onModuleInit`, a test runner's
setup hook. The framework fixes what the function is, so a block exists only for a why.

- **The what threshold is `why-bound`.** The framework fixes the name and the signature, so the what
  is never in question and a sentence supplying it says what every loader does.
- **The why radius is `repository` (what this instance deliberately does not do and the outside
  reason, or why a lifecycle hook runs work that looks like it belongs elsewhere).**
- Reader: someone opening the module who already knows what a loader is, and wants to know what this
  one does differently
- **The opening is the agent vantage, as on any function, but the sentence names what is particular
  to this instance, never the framework's job.**
- **The block takes no tags by default.** `@param` on a loader documents an argument the framework
  typed and every reader knows.
- **Never restate the framework's contract.** `Loads the data for the route.` says what every loader
  does.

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

This section covers an overloaded function: several signatures a caller can see, and one
implementation signature that they do not call.

- **The core block goes on the implementation signature, because that is the block hover shows.**
- **An overload signature takes a block of its own only where that signature needs something the
  core block cannot say (which of two similar inputs it accepts, a constraint on one form).** Such a
  block adds to the core block, and an overload with nothing specific to say carries nothing.
- **The thresholds below apply to the implementation's block.**
- **Both reaches take the agent vantage, and `@param` and `@returns` follow the all-or-none terms.**
- **Never write a block above the first overload narrating the dispatch ("if given a string, …; if
  given a slug, …").**

### Exposed Overloads (code = `exposed`, path = `functions|overloads|exposed`)

- **The what threshold is `public-surface`, per overload.** A caller choosing between them sees the
  list on hover and no body at all.
- **The why radius is `repository`, as above.**
- Reader: a caller choosing between the overloads, who sees them listed on hover
- **The opening, the tags and the prohibition are as above.**

### Internal Overloads (code = `internal`, path = `functions|overloads|internal`)

- **The what threshold is `why-bound`, per overload.** A module-local overload set is read with the
  implementation directly beneath it.
- **The why radius is `repository`, as above, and it is the whole justification for the block.**
- Reader: someone already in the file
- **The opening, the tags and the prohibition are as above.**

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

This leaf covers the `@param`, `@returns` and `@throws` tags on any function or method. Each is a
member of the signature (a name and a type) and takes the member's bar, inside the shape
`docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md` fixes.

- **The what threshold is `name-gap`.** A tag is a part of the signature, met in a list the reader
  is scanning, so it earns a sentence only where the name and the type leave something open: the
  unit, what `null` means on return, which error is thrown for which input.
- **Where the name and type say it all, the tag is omitted, and if one parameter is documented, all
  of them are.**
- **The why radius is `repository`.** A constraint on one argument or on the return that comes from
  outside the code (the domains a mail provider accepts, the unit an external API fixes, the
  condition an outside system raises an error under) belongs on that tag rather than in the
  description's second paragraph. A `@throws` condition the body decides is the body, and a
  description of how the return is computed is the how.
- Reader: a caller at a call site, hovering the function, who has the parameter's name and type and
  nothing else
- **The opening takes two vantages, one per tag.**
- **`@param` is a slot (the caller supplies the argument), so `The user's first name.` and
  `Defines the domain the address is created under.` are both correct.**
- **`@returns` is a value the caller receives, so it takes the noun phrase alone:
  `The constructed email address.`**
- **This leaf is the tags.**
- **Write a brace-wrapped `{Type}` on every `@param` and `@returns`, no hyphen before the
  description, and the tags in the order
  `docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md` sets.**
- **Never restate the name and type.** `@param {string} id The id.` says what the signature says;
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
