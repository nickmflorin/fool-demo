<!-- Generated from .rule-library/code-quality/style/commenting/jsdoc/applications/functions.md by `yarn rules:build` — edit the library file, never this one. Rule body: d8aef0bb7c12 -->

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

## Plain Functions (code = `plain`, path = `functions|plain`)
- **The opening is the agent vantage, a predicate whose subject is the function (`Loads`, `Sorts`, `Parses`, `Builds`), never `A function that loads…`.**
- **Where a why exists, the block still opens with the what.**
- **The tags `@param`, `@returns` and `@throws` follow the terms `docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md` sets, with their content at `functions|parameters-return`.**
- **Never write the body in prose (what the function calls, iterates or returns in each branch).**

### Exposed Plain Functions (code = `exposed`, path = `functions|plain|exposed`)
- **The what threshold is `public-surface`.**
- **The why radius is `repository` (a constraint an external system imposes, a fact about the data in production, a failure the obvious implementation produced).**
- **The opening, the tags and the prohibition are as above.**

### Internal Plain Functions (code = `internal`, path = `functions|plain|internal`)
- **The what threshold is `why-bound`.**
- **The why radius is `repository`, and it is the whole justification for the block.**
- **The opening, the tags and the prohibition are as above.**

## Type Guards and Assertion Functions (code = `type-guards-assertions`, path = `functions|type-guards-assertions`)
- **The block on a guard or an assertion carries the why, which is the same at both reaches: where the input comes from and what that source guarantees.**
- **The opening is the agent vantage, `Narrows` for a guard and `Asserts` for an assertion.**
- **The `@throws` tag names the error an assertion raises.**
- **`@returns` is never written on a guard.**
- **Never write the checks in prose, in any register.**

### Exposed Guards and Assertions (code = `exposed`, path = `functions|type-guards-assertions|exposed`)
- **The what threshold is `public-surface`.**
- **The why radius is `repository`, as above.**
- **The opening, the tags and the prohibition are as above.**

### Internal Guards and Assertions (code = `internal`, path = `functions|type-guards-assertions|internal`)
- **The what threshold is `why-bound`.**
- **The why radius is `repository`, as above, and it is the whole justification for the block.**
- **The opening, the tags and the prohibition are as above.**

## Hooks (code = `hooks`, path = `functions|hooks`)
- **The why comes from the product decision behind a cadence, the platform constraint that forced a subscription, the failure a naive version produced.**
- **The opening is the agent vantage (`Tracks`, `Manages`, `Subscribes`, `Derives`).**
- **The tags are `@param` and `@returns`, on the same all-or-none terms a plain function takes.**
- **Never write the effects or the re-render behavior in prose.**

### Exposed Hooks (code = `exposed`, path = `functions|hooks|exposed`)
- **The what threshold is `public-surface`.**
- **The why radius is `repository`, as above.**
- **The opening, the tags and the prohibition are as above.**

### Internal Hooks (code = `internal`, path = `functions|hooks|internal`)
- **The what threshold is `why-bound`.**
- **The why radius is `repository`, as above, and it is the whole justification for the block.**
- **The opening, the tags and the prohibition are as above.**

## Framework Contract Exports (code = `framework-contract-exports`, path = `functions|framework-contract-exports`)
- **The what threshold is `why-bound`.**
- **The why radius is `repository` (what this instance deliberately does not do and the outside reason, or why a lifecycle hook runs work that looks like it belongs elsewhere).**
- **The opening is the agent vantage, as on any function, but the sentence names what is particular to this instance, never the framework's job.**
- **The block takes no tags by default.**
- **Never restate the framework's contract.**

## Overloads (code = `overloads`, path = `functions|overloads`)
- **The core block goes on the implementation signature, because that is the block hover shows.**
- **An overload signature takes a block of its own only where that signature needs something the core block cannot say (which of two similar inputs it accepts, a constraint on one form).**
- **The thresholds below apply to the implementation's block.**
- **Both reaches take the agent vantage, and `@param` and `@returns` follow the all-or-none terms.**
- **Never write a block above the first overload narrating the dispatch ("if given a string, …; if given a slug, …").**

### Exposed Overloads (code = `exposed`, path = `functions|overloads|exposed`)
- **The what threshold is `public-surface`, per overload.**
- **The why radius is `repository`, as above.**
- **The opening, the tags and the prohibition are as above.**

### Internal Overloads (code = `internal`, path = `functions|overloads|internal`)
- **The what threshold is `why-bound`, per overload.**
- **The why radius is `repository`, as above, and it is the whole justification for the block.**
- **The opening, the tags and the prohibition are as above.**

## Parameters and Return (code = `parameters-return`, path = `functions|parameters-return`)
- **The what threshold is `name-gap`.**
- **Where the name and type say it all, the tag is omitted, and if one parameter is documented, all of them are.**
- **The why radius is `repository`.**
- **The opening takes two vantages, one per tag.**
- **`@param` is a slot (the caller supplies the argument), so `The user's first name.` and `Defines the domain the address is created under.` are both correct.**
- **`@returns` is a value the caller receives, so it takes the noun phrase alone: `The constructed email address.`**
- **This leaf is the tags.**
- **Write a brace-wrapped `{Type}` on every `@param` and `@returns`, no hyphen before the description, and the tags in the order `docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md` sets.**
- **Never restate the name and type.**

Full rule: .rule-library/code-quality/style/commenting/jsdoc/applications/functions.md
