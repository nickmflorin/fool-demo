<!-- Generated from .rule-library/code-quality/style/commenting/jsdoc/applications/types.md by `yarn rules:build` — edit the library file, never this one. Rule body: d956802f2d8e -->

# Types (code = `types`, path = `types`)

The thresholds (`name-gap`, `public-surface`, `why-bound`, `none`), the why radius (`repository`),
reach, the vantages and the why sources are defined in the
`code-quality/style/commenting/jsdoc/content` rule under "Thresholds, Reach and Vantage"; the
argument and the registry of every leaf are
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`.

This category files a type that is not a list of named members: an enum, a union, an alias of a
primitive, a named function signature, a generic utility, and the type parameters those declare. The
declaration is the whole of the type: there is no member list to document per member, and either no
body at all or a type expression standing where a body would. The block supplies the concept and
never the expression, which is directly below it.

Two kinds of declaration file elsewhere: an interface, an object type alias or a decorated class
(`record-types`), and a schema value from which a type is inferred (`values|schemas`).

- **The block on a type supplies the concept and never the expression, which is directly below it.**

### The Enum Itself (code = `self`, path = `types|enums|self`)
- **The what threshold is `public-surface`.**
- **The why radius is `repository` (the human procedure or product rule that fixes the size of the set, or the outside vocabulary the members mirror).**
- **The opening is the definition vantage, `Defines`.**
- **The block takes no tags in the ordinary case, and takes `{@link}` to the neighboring set where two are easily confused.**
- **Never write a block that lists the members.**

### Enum Members (code = `members`, path = `types|enums|members`)
- **The what threshold is `name-gap`.**
- **The why radius is `repository`, rare on a member, and sourced outside the code where it exists at all.**
- **The opening is the value vantage, a noun phrase completing "this member is".**
- **A member is read at a comparison or a switch and supplied by nobody, so `Indicates`, `Represents` and `Marks` are wrong.**
- **The block takes no tags.**
- **Never write a restatement of the name.**

## Unions (code = `unions`, path = `types|unions`)
- **The what threshold is `public-surface`.**
- **The why radius is `repository` (the product rule that closes the set, the outside vocabulary the literals mirror, or an order that is load-bearing when a union's order normally is not).**
- **The opening is the definition vantage, `Defines`.**
- **The block takes no tags except `{@link}` to the discriminated record types where the union is over them.**
- **Never write a sentence per variant.**

## Primitive Aliases (code = `primitive-aliases`, path = `types|primitive-aliases`)
- **The what threshold is `public-surface`, and the alias is the case where it pays most:**
- **The why radius is `repository` (what system issues the value, and why it is not interchangeable with a look-alike alias).**
- **The opening is the definition vantage, `Defines`.**
- **The block takes no tags.**
- **Never write a restatement of the primitive.**

## Function Types (code = `function-types`, path = `types|function-types`)
- **The what threshold is `public-surface`.**
- **The why radius is `repository` (an obligation on implementers sourced outside the code, such as that it must not throw, or that it may be called more than once for one event).**
- **The opening is the definition vantage, `Defines`, never the agent form a real function takes.**
- **The block takes no tags.**
- **`@param` and `@returns` are not written: the parameters and the return are the type expression, directly below.**
- **Never write a restatement of the signature.**

## Utility Types (code = `utility-types`, path = `types|utility-types`)
- **The what threshold is `public-surface`.**
- **The why radius is `repository` (the mistake the utility exists to prevent, or the reason the obvious built-in was wrong in practice).**
- **The opening is the agent vantage, as in `Maps`, `Extracts`, `Narrows`, `Resolves`.**
- **The block takes `@template`, one per type parameter whose intent the name and the constraint leave open, on the terms `docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md` sets.**
- **No tag other than `@template` is written on a utility type.**
- **Never write the expression in prose.**

## Type Parameters (code = `type-parameters`, path = `types|type-parameters`)
- **The what threshold is `name-gap`.**
- **The why radius is `repository`, and a parameter almost never carries one.**
- **The opening is the slot vantage (the reader supplies the parameter when they instantiate the generic), written as the `@template` tag's description.**
- **The block takes `@template`, one per parameter documented, placed after the description and before `@param` on the terms `docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md` sets.**
- **`@template` takes no brace-wrapped type, because the parameter is the type.**
- **Consistency is per block: if one parameter is documented, all of them are.**
- **Never write a description restating the constraint.**

Full rule: .rule-library/code-quality/style/commenting/jsdoc/applications/types.md
