<!-- Generated from .rule-library/code-quality/typescript/discriminated-unions.md by `yarn rules:build` — edit the library file, never this one. Rule body: d406eaeb27a8 -->

# Discriminated Unions

A type is the union of the shapes that actually occur, and each member is closed with `?: never` on
every property it does not carry. Independent optionals are not used to describe forms.

Four neighboring subjects have their own pages:

- **Each form a value can take is one member of a union, distinguished by a discriminant, holding exactly the properties that form carries.**
- **A property that exists in one form is declared `?: never` on every member without it, so a value carrying it is not that form, whether it is an object literal or a variable of a wider shape.**
- **A pair that is present or absent together is declared `?: never` on the absent member, so one cannot appear without the other.**
- **A type resembles the data it describes, erring toward the shape that makes narrowing shortest.**
- **Where a reader checks more than the discriminant to use a property safely, the property belongs to a member the discriminant selects, and the type is restated until it does.**
- **Values that are present together, absent together or derived from one source are declared as one value, whether as two members, two parameters, two props or two pieces of state.**
- **A function that derives two values from one input returns one value, and a parent never splits one value into two props for a child to reassemble.**
- **A group that is present or absent needs no discriminant: `| null` on the group is the whole distinction.**
- **Restating a flattened type as a union changes every consumer's narrowing, so it is made together with its consumers.**
- **Existing flattened types convert when a change already touches them, never in a sweep.**

## `?: never` Closes Each Member
- **Close each member with `?: never`, because that is what closes it for every value rather than for literals alone.**

Full rule: .rule-library/code-quality/typescript/discriminated-unions.md
