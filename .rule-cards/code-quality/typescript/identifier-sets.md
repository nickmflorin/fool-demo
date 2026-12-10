<!-- Generated from .rule-library/code-quality/typescript/identifier-sets.md by `yarn rules:build` — edit the library file, never this one. Rule body: e898556f234f -->

# Identifier Sets and Their Models

An **identifier set** is a finite set of named values that code chooses between, such as the kinds
of manifest a workspace can carry. Its **model** is the one record that links each member to its
other properties.

- **Declare the set once, in the form the table under _The Form a Set Takes_ picks, and read it by member everywhere (`ManifestType.Node`), never by its string.**
- **Make each value the slug of its key.**
- **Make every other property of a member a field of the model, never a second set and never a record of its own.**

## The Form a Set Takes
- **A set whose members' order is part of the data, such as stages, is a `readonly` array `as const`.**
- **A set imported by consumers that switch over or compare its value is a string `enum`, imported by the consumer.**
- **A set imported by consumers only to state an input or a prop is a string `enum`, with the input typed as `` `${Set}` ``.**
- **Any other set is a string `enum`.**
- **Node refuses an `enum`, which emits code, so a file Node runs directly (the tooling's `.mts` files) declares the frozen object.**
- **An array declares a set only where position matters, or where the set is a subset of a parent set that code iterates or guards on, constrained `as const satisfies readonly Parent[]`.**
- **Every other unordered set is never an array with a union derived from it, even where code only tests membership with `includes`.**
- **Before writing `as const` on an array of names, or `(typeof Names)[number]`, state why the order is data or which parent set the array is a subset of. With neither, declare the `enum` or the frozen object.**
- **A frozen object serves any row an `enum` cannot, and its derived type shares the object's name.**
- **An enum the schema carries is generated as a string `enum` with its guard, assertion and member list, per `.rule-library/architecture/data-exchange/generated-enums.md`, and is imported rather than declared.**
- **A set whose order is read anywhere (a message that lists the members, a generated table, a report) is an array.**

## Each Value Is the Slug of Its Key
- **A value is unique and carries no spaces, no capitals and no wording a reader would be shown.**
- **A set whose values are labels is never written, as an `enum` or as a frozen object.**
- **A set whose values another system owns keeps those spellings: a harness's event names, ESLint rule ids, yarn script names, environment variable names, OS error codes and a GraphQL schema's enum names.**

## Every Other Property Is a Field of One Model
- **Hold every other property of a member in one record keyed by the set, `as const satisfies Record<Set, { ... }>`.**
- **Add a new property as a new field of that record.**
- **A property whose value is a component or an element, such as an icon, is never a field of the model.**

## The Model Has Derived Types and an Accessor
- **Derive the model's type and each field's type from the record, with a type parameter that defaults to the whole set: `Manifest<T>` and `ManifestFileName<T>`.**
- **Read a field through one accessor generic on that parameter, so a caller that passes a member receives the narrow type of that member's field.**

## Applying the Convention
- **This governs a set declared now and a set a change already edits, per `docs/wiki/practices/workflow/change-scope.md`.**
- **An array that declares an unordered set converts in the change that edits it, never in a sweep.**

Full rule: .rule-library/code-quality/typescript/identifier-sets.md
