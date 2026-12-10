<!-- Generated from .rule-library/code-quality/typescript/string-types.md by `yarn rules:build` — edit the library file, never this one. Rule body: 942d36178f91 -->

# String Types

A string is typed as the strings it can hold: a path, an identifier, an event name, a key, a unit or
a status has a set or a shape, and the type states it. The type is chosen by what is known about the
value, strongest first:

How a fixed set is declared, with its type derived from one runtime array or enum, is
`docs/wiki/practices/code-quality/typescript/type-guards.md`. This rule covers the second and third
rows, and the line between them and `string`.

## A String With a Shape Is a Template Literal Type
- **Type a string whose every value starts, ends or joins the same way as a template literal type.**
- **Narrow a shape as far as its parts are known: `${string}` where a part is free, `${number}` where it is numeric, and a union where it is one of a set.**

## A Name Built From Parts Is Composed From Their Types
- **Type a string assembled from the members of other sets by assembling it from their types, and use a mapped type over the result so each combination is a required key.**
- **Use the intrinsic string types for casing, and a key remapped with `as` to derive one set of keys from another, so the two stay in step by construction.**

## A Runtime String Enters Through a Guard
- **Bring a string that arrives at run time to the narrow type through a guard that checks the shape, never through an assertion.**
- **Type a format no pattern of slots can express (a UUID, a slug, an ISO date) as a branded type with its guard.**

## Two Kinds of Id Are Two Types
- **Type an identifier for the thing it identifies.**
- **Tell two kinds of id of different shapes apart with a template literal type, and give two kinds of id of the same shape a branded type each.**
- **Declare a brand with a `unique symbol`, and produce the branded value where it enters the program, through the schema that parses the row or response, so no call site asserts one.**

## Where `string` Is Right
- **Use plain `string` for free text: a message, a display name, a search query, anything a person typed.**
- **Use plain `string` for a value this code forwards and decides nothing from, which keeps its source's type, per `docs/wiki/practices/code-quality/typescript/type-widening.md`.**
- **Use plain `string` for a composition too large to state: a template over several large unions multiplies, and the compiler refuses a union past one hundred thousand members.**
- **Compose the parts consumers branch on, and leave the rest a `${string}` slot.**
- **Declare a record keyed by a template literal type with a `${string}` or `${number}` slot as `Partial`, per `docs/wiki/practices/code-quality/typescript/indexed-access.md`.**

## Applying the Convention
- **The change that narrows a `string` also updates every caller of its declaration.**

Full rule: .rule-library/code-quality/typescript/string-types.md
