<!-- Generated from .rule-library/code-quality/style/commenting/jsdoc/applications/classes.md by `yarn rules:build` — edit the library file, never this one. Rule body: da9cb148c6d0 -->

# Classes (code = `classes`, path = `classes`)

The thresholds (`name-gap`, `public-surface`, `why-bound`, `none`), the why radius (`repository`),
reach, the vantages and the why sources are defined in the
`code-quality/style/commenting/jsdoc/content` rule under "Thresholds, Reach and Vantage"; the
argument and the registry of every leaf are
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`.

This leaf covers a class with behavior of its own: a service, a repository, a controller, a gateway,
or anything whose members include a method the class itself defines. Reach splits most leaves: a
public member is read by a caller with no body in view, a protected or private one by someone
already in the class.

This leaf does not cover two neighboring kinds of class. A class whose members are decorated fields
and nothing else (an entity, an object type, an input type) is `record-types|data-shapes`, and an
abstract class that only declares what implementers must provide is
`record-types|behavioral-contracts`.

## The Class Itself (code = `self`, path = `classes|self`)
- **The what threshold is `public-surface`.**
- **The why radius is `repository` (a business invariant its callers must know or a lifetime rule the framework does not enforce).**
- **The opening is the agent vantage, a predicate naming the responsibility (`Owns`, `Coordinates`, `Resolves`, `Schedules`), never the classifier (`A class that owns…`) and never the `Defines` a shape takes.**
- **Any class may open on `An extension of {@link SomeBase} that…`.**
- **An `Error` subclass may open on `Thrown when…` or `An {@link Error} that is thrown when…`.**
- **The block takes no tags.**
- **`@property` is disallowed; members are documented on the members.**
- **Never write the method list in prose.**

## Constructors (code = `constructor`, path = `classes|constructor`)
- **The what threshold is `why-bound`.**
- **The why radius is `repository` (a dependency injected in a non-obvious way for a reason outside the code, or work done at construction that an outside system's behavior forces).**
- **The opening is the agent vantage, `Constructs`, and the sentence names what is particular to this constructor, never that it constructs the class.**
- **The block takes no tags by default.**
- **Never write the dependency list in prose, or in `@param` tags.**

## Methods (code = `methods`, path = `classes|methods`)
- **A method with no counterpart on an interface or an abstract parent makes its own promise, and is documented here.**
- **A method written to satisfy a contract inherits a promise already documented, and adding a block produces a second copy.**
- **An override that changes what a caller may rely on is an own method, filed at `classes|methods|own|exposed`, and its block states only the difference.**

### Own Methods (code = `own`, path = `classes|methods|own`)
- **The why is `repository` at both reaches (a constraint an external system imposes, a fact about the data, a product decision), and an edge case the body handles is the body rather than a why.**
- **Both take the agent vantage: `Loads`, `Records`, `Resolves`, never classified by syntax, since `A method on this class that resolves…` names what the reader is already looking at.**
- **`@param`, `@returns` and `@throws` follow the terms of `functions|parameters-return`, and neither reach puts the body into prose.**

### Exposed Own Methods (code = `exposed`, path = `classes|methods|own|exposed`)
- **The what threshold is `public-surface`.**
- **The why radius is `repository`, as in _Own Methods_.**
- **The opening, the tags and what is never written are as in _Own Methods_.**

### Internal Own Methods (code = `internal`, path = `classes|methods|own|internal`)
- **The what threshold is `name-gap`.**
- **The why radius is `repository`, as in _Own Methods_.**
- **The opening, the tags and what is never written are as in _Own Methods_.**

### Implementing Methods (code = `implementing`, path = `classes|methods|implementing`)
- **The what threshold is `none`.**
- **The why radius does not apply.**
- **The opening does not apply.**
- **The block takes no tags.**
- **Never write a copy of the contract's block.**

## Accessors (code = `accessors`, path = `classes|accessors`)
- **The why is `repository` at both reaches (the fact about the data that makes the value what it is, the product rule a setter enforces).**
- **Both take the value vantage for a getter, since the caller meets a value whatever the body does to produce it, so `The elapsed time between…` and never `Returns the elapsed time…`.**
- **A setter is a slot, because the caller supplies it, and opens on a noun phrase naming what supplying it settles.**
- **Neither reach writes `@returns`, which restates the property's type, and neither puts the computation into prose in any register.**

### Exposed Accessors (code = `exposed`, path = `classes|accessors|exposed`)
- **The what threshold is `name-gap`.**
- **The why radius is `repository`, as in _Accessors_.**
- **The opening, the tags and what is never written are as in _Accessors_.**

### Internal Accessors (code = `internal`, path = `classes|accessors|internal`)
- **The what threshold is `why-bound`.**
- **The why radius is `repository`, as in _Accessors_, and it is the whole justification for the block.**
- **The opening, the tags and what is never written are as in _Accessors_.**

## Properties (code = `properties`, path = `classes|properties`)
- **The why is `repository` at both reaches.**
- **Both take the value vantage (a noun phrase completing "this member is") for the ordinary field, which a consumer reads off an instance and never sets.**
- **A field a caller is expected to assign is a slot, and opens on a noun phrase naming what assigning it settles.**
- **`@default` is written where the value is assigned somewhere the declaration does not show (a constructor, a lifecycle hook) and not where the initializer is on the declaration line.**
- **Neither reach restates the name and the type, and neither describes how or when the class assigns the value.**

### Exposed Properties (code = `exposed`, path = `classes|properties|exposed`)
- **The what threshold is `name-gap`.**
- **The why radius is `repository`, as in _Properties_.**
- **The opening, the tags and what is never written are as in _Properties_.**

### Internal Properties (code = `internal`, path = `classes|properties|internal`)
- **The what threshold is `why-bound`.**
- **The why radius is `repository`, as in _Properties_, and it is the whole justification for the block.**
- **The opening, the tags and what is never written are as in _Properties_.**

## Static Members (code = `static-members`, path = `classes|static-members`)
- **A static member borrows the leaf that matches its shape: a static method behaves as `functions|plain` does and a static field as `values|constants` does, at the class's reach rather than the module's, except that a private static member takes the `name-gap` threshold below.**
- **The why is `repository` at both reaches, the opening follows the shape (the agent vantage for a method, the definition vantage for a field), and neither reach puts the body or the initializer into prose, nor writes a block on a static factory that restates the class's own.**

### Exposed Static Members (code = `exposed`, path = `classes|static-members|exposed`)
- **The what threshold is `public-surface`.**
- **The why radius is `repository`, as in _Static Members_.**
- **The opening, the tags and what is never written are as in _Static Members_.**

### Internal Static Members (code = `internal`, path = `classes|static-members|internal`)
- **The what threshold is `name-gap`.**
- **The why radius is `repository`, as in _Static Members_.**
- **The opening, the tags and what is never written are as in _Static Members_.**

Full rule: .rule-library/code-quality/style/commenting/jsdoc/applications/classes.md
