<!-- Generated from .rule-library/code-quality/typescript/types-interfaces.md by `yarn rules:build` — edit the library file, never this one. Rule body: 5f40f8c99488 -->

# Types and Interfaces

Every property declared on a type or an interface carries the `readonly` modifier:

The modifier applies to every named object type declaration (props interfaces, model types, options
objects, action results and configuration shapes) and to generated code.

## Choosing Between Them
- **Declare an `interface` for every component props declaration.**
- **Declare an `interface` for the contract a class declares with `implements`.**
- **Declare an `interface` for the shape a function destructures from a single options argument.**
- **Declare a `type` when the shape needs an index signature, written or inferred.**
- **Switch an interface to a type alias to satisfy a `Record` constraint.**
- **Declare a `type` where an interface cannot express the shape at all: a union, a tuple, a mapped or conditional type, or an alias of a primitive or function type.**

## A Class's Contract Is Named `I` Plus the Class
- **Name an interface written as the contract a class implements with an `I` in front of the class's name.**
- **Keep the plain name on the class, and have the consumer's field, parameter or property name the contract.**
- **Name a contract several classes implement, none of them named for it, `I` plus the role they share.**
- **Use the `I` prefix only on a contract a class implements; a props interface, a data shape, an options object and every other interface no class `implements` keeps its plain name.**

## The Modifier Governs the Key, Not the Value
- **Put `readonly` on the property, and never make the value readonly in place of the key.**

## Omitting `readonly`
- **Omit `readonly` only for a property genuinely assigned after construction (an accumulator, a builder assembled across several statements).**
- **Omit `readonly` on exactly those properties, never across the whole type.**
- **Never remove an existing `readonly` to make code compile or to silence a type error.**

## No Blank Line Between Members
- **Never separate the members of an interface, a type literal or an object literal with blank lines, including when each carries its own JSDoc block.**

Full rule: .rule-library/code-quality/typescript/types-interfaces.md
