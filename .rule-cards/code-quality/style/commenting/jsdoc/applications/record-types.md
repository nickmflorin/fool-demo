<!-- Generated from .rule-library/code-quality/style/commenting/jsdoc/applications/record-types.md by `yarn rules:build` — edit the library file, never this one. Rule body: a0c6f77078fe -->

# Record Types (code = `record-types`, path = `record-types`)

The thresholds (`name-gap`, `public-surface`, `why-bound`, `none`), the why radius (`repository`),
reach, the vantages and the why sources are defined in the
`code-quality/style/commenting/jsdoc/content` rule under "Thresholds, Reach and Vantage"; the
argument and the registry of every leaf are
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`.

A record type is any declaration whose public surface is a list of named members: an `interface`, a
`type` alias of an object shape, and a class whose members are decorated fields and nothing else
(the api's TypeORM entities and its GraphQL object and input types). The role places a declaration
here, never the keyword: a decorated entity class is documented like an interface.

Three roles sit beneath this category, divided by who reads the type. A **data shape** is read by
someone handling data; a **behavioral contract** by someone choosing or writing an implementation;
**component props** by a caller supplying them and by the component destructuring them. Each role
has a `self` and its members, and the block on each is written to that role's reader.

Not here: unions, enums and every type that is not a list of members (`types`); a class with
behavior of its own (`classes`); the component a props interface belongs to (`components`).

### The Data Shape Itself (code = `self`, path = `record-types|data-shapes|self`)
- **The what threshold is `public-surface`.**
- **The why radius is `repository`.**
- **The opening is the definition vantage, where the reader refers to the shape by name: `Defines` for a shape this code owns, `Describes` for one that mirrors something outside it, a stored row or a wire format.**
- **The block takes no tags in the ordinary case.**
- **`@property` is disallowed. Members are documented on the members.**
- **Never write a block that enumerates the members.**
- **On a decorated class, a block restating what the decorators declare (the table, the columns, the keys) is the same enumeration in a longer form.**

### Data Shape Members (code = `members`, path = `record-types|data-shapes|members`)
- **The what threshold is `name-gap`.**
- **The why radius is `repository`.**
- **The opening is the value vantage, a noun phrase completing "this member is".**
- **A member of a shape the reader receives is read, never supplied, so `Holds`, `Names` and `Records` prepend an agent's verb to a phrase that already read correctly.**
- **A member of a shape the reader constructs (an input type, a DTO, a form payload) is a slot instead, and opens on a noun phrase naming what supplying it settles.**
- **The block takes `@default` where a default is applied somewhere the signature does not show it.**
- **No tag other than `@default` is written; the annotation is the type.**
- **Never write a restatement of the name and the type.**
- **On a decorated field, the block never repeats what the decorator says; a column's name, type and nullability are declared directly beneath it.**

### The Contract Itself (code = `self`, path = `record-types|behavioral-contracts|self`)
- **The what threshold is `public-surface`.**
- **The why radius is `repository` (an obligation every implementation carries that no method signature states and no implementation demonstrates, such as an ordering the domain forces or a guarantee promised outside the code).**
- **The opening is the definition vantage, and always `Defines`.**
- **A contract is something this code owns, so it mirrors nothing and never takes `Describes`.**
- **The block takes no tags in the ordinary case.**
- **`@property` is disallowed. Methods are documented on the methods.**
- **Never write a block that recites the methods.**

### Contract Methods (code = `methods`, path = `record-types|behavioral-contracts|methods`)
- **The what threshold is `public-surface`.**
- **The why radius is `repository`.**
- **The opening is the agent vantage, where the reader calls it, so it is a predicate whose subject is the method: `Loads`, `Records`, `Resolves`.**
- **Never classify a contract method as one: `A method that loads…` names the syntax the reader is looking at.**
- **The block takes `@param`, `@returns` and `@throws` as on a function, on the terms `docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md` sets: include one where it adds what the signature does not, and if one parameter is documented, all of them are.**
- **Never write a second copy on the implementing class.**
- **A method declared on a contract is documented once, on the contract; the implementation is `classes|methods|implementing`, whose answer is to write nothing.**

### Contract Properties (code = `properties`, path = `record-types|behavioral-contracts|properties`)
- **The what threshold is `name-gap`.**
- **The why radius is `repository` (what the value promises across every implementation, sourced outside the code rather than from any one of them).**
- **The opening is the value vantage, a noun phrase completing "this member is".**
- **A caller reads the property off an implementation and never sets it, so `Holds` and `Defines` are both wrong here.**
- **The block takes `@default` where an implementation is expected to supply one and the interface cannot show it.**
- **No tag other than `@default` is written.**
- **Never write a restatement of the name and the type, nor a sentence describing how any one implementation computes the value.**

### The Props Interface Itself (code = `self`, path = `record-types|component-props|self`)
- **The what threshold is `why-bound`.**
- **Export breadth is not a reason here: a props interface is public by construction.**
- **The why radius is `repository`, and the why must additionally span members that no single member can carry, and that the type could not have expressed instead.**
- **Check the second condition first: a pair of props that must appear together is a discriminated union rather than a sentence.**
- **The opening is the definition vantage, `Defines`, where a block exists at all.**
- **The block takes no tags.**
- **`@property` is disallowed. Members are documented on the members.**
- **Never write the restating block, in any of its forms: `The props for X.`, `Props for the X component.`, `Defines the props of X.` standing alone with no why beneath it.**

### Callback Props (code = `callbacks`, path = `record-types|component-props|callbacks`)
- **The what threshold is `name-gap`, and what the type most often leaves open is when the handler fires.**
- **A callback prop is still a member.**
- **The why radius is `repository` (the product rule behind when the handler fires, or the platform event it mirrors).**
- **The opening is the slot vantage, where the caller supplies the handler, so the opening is a noun phrase:**
- **The block takes no tags.**
- **`@param` and `@returns` are not written: the arrow type is the signature, and the member's sentence says when the handler runs rather than what its arguments are.**
- **Never write a function's block on a member (a verb opening, a `@param` list), nor a restatement of the name.**

### Value Props (code = `properties`, path = `record-types|component-props|properties`)
- **The what threshold is `name-gap`: the unit, what `null` or absence means, and, in the recurring case, where a default is applied.**
- **The why radius is `repository`.**
- **The opening is the slot vantage, where a caller supplies the prop, and supplying it settles something about the component, so the opening is a noun phrase naming what supplying it settles:**
- **`Defines`, `Holds` and `Names` are wrong: they are verbs on something that does nothing.**
- **The block takes `@default` where the component body applies one, which a reader cannot recover from the signature at all, and this is where it goes.**
- **No tag other than `@default` is written.**
- **Never write a restatement of the name and the type.**

Full rule: .rule-library/code-quality/style/commenting/jsdoc/applications/record-types.md
