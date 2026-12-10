# TypeScript

This module holds the conventions governing the type system: what may be declared, what must be
validated, and what may never be asserted.

## Sections

1. [Compile-Time Errors](./compile-time-errors.md): A mistake a later change can make is a compile
   error wherever the type system can make it one; the contract refuses misuse, and a runtime
   warning, throw or fallback remains only at a boundary
2. [Conditional Branching](./conditional-branching.md): Deciding logic is a top-down tree of simple,
   exclusive paths with shared steps in small functions; each fact is tested once where the code
   first has it, no case is stored in a value for a later test, a function a branch calls returns
   its branch's whole result, and no branch cannot happen
3. [Discriminated Unions](./discriminated-unions.md): A type is the union of the shapes that
   actually occur, `?: never` closes each member to the others' properties, and the type follows the
   data rather than flattening it
4. [Exhaustiveness](./exhaustiveness.md): Branching on a literal union, enum or discriminant is
   compiler-verified; a keyed record first, an annotated return type second, a `never` guard last;
   untrusted input validates into the union before any dispatch, and a boolean is never switched on
5. [Function Signatures](./function-signatures.md): No two positional parameters share a type; the
   arguments the name implies are positional and everything else arrives in one options object
6. [Identifier Sets and Their Models](./identifier-sets.md): A finite set of identifiers is a string
   enum, or a frozen object where Node strips types; its values are slugs, and every other property
   of a member lives in one model record keyed by the set
7. [Indexed Access](./indexed-access.md): An index access is an unchecked assertion; `.at()` and
   `find` over indexing, `for...of` over an index loop, `Partial<Record>` for every non-finite key,
   and the element type derived when widening with `undefined`
8. [Object Mapping](./object-mapping.md): An object derived from another destructures out its
   exclusions, spreads the rest, and states only what it adds or transforms
9. [Optional Keys](./optional-keys.md): An object whose keys may be absent is built with
   `pruneObject` rather than a conditional spread per key, and a payload serialized as JSON needs
   neither
10. [String Types](./string-types.md): A string is typed as the strings it can hold; a literal union
    for a finite set, a template literal type for a shape, a type composed from its parts for a
    derived name, and plain `string` only for free text
11. [Type Coercion](./type-coercion.md): `unknown` over `any`, validation over assertion,
    `satisfies` over `as`, and the type-level positions where an assertion is still legitimate
12. [Type Guards](./type-guards.md): Guards and assertion functions are total, cast the value rather
    than the reference, and derive every finite union from its runtime members
13. [Type Widening](./type-widening.md): A declaration is never typed wider than the value it holds;
    the one permitted widening is local, temporary and exact
14. [Types and Interfaces](./types-interfaces.md): `interface` for props, `implements` clauses and
    parameter objects; `type` when an index signature is needed; `readonly` on every declared
    property; no blank line between members

## Content

The unifying idea is that the compiler is the enforcement mechanism, so a convention that the
compiler cannot check is worth less than one it can. Where a rule offers several forms, they are
ordered by how much verification each buys.

### What Belongs Here

This module holds the rules about types, declarations and narrowing: what the compiler can be made
to prove, and the constructs that make it prove more.

### What Does Not

Four neighboring subjects belong to other modules:

| Not this                                 | It goes here instead        |
| ---------------------------------------- | --------------------------- |
| React-specific typing                    | [react/](../react/index.md) |
| Comment and string style                 | [style/](../style/index.md) |
| What a binding is **named**              | [style/](../style/index.md) |
| Which syntactic form declares a function | [style/](../style/index.md) |
