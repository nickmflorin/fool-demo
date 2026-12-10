---
name: rule-cards-prose
description: Holds the requirements cards of the rules its agents are most often held on, preloaded by agents through their skills list.
user-invocable: false
---

rule-card code-quality/style/commenting/jsdoc/applications/classes da9cb148c6d0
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

rule-card code-quality/style/commenting/jsdoc/applications/file 1a7fb325df82
# The File (code = `file`, path = `file`)

The thresholds (`name-gap`, `public-surface`, `why-bound`, `none`), the why radius (`repository`),
reach, the vantages and the why sources are defined in the
`code-quality/style/commenting/jsdoc/content` rule under "Thresholds, Reach and Vantage"; the
argument and the registry of every leaf are
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`.

This leaf covers the file as a whole: a block at the top, above the first import, attached to no
declaration. A file gets no module-level block by default, and a block summarizing its name or
exports is the banner `docs/wiki/practices/code-quality/style/commenting/comments.md` bans. The
block exists only for context about the file as a whole that is visible nowhere inside it; the
common case is a configuration module (a Vite, ESLint or Playwright config) whose deviations from a
tool's defaults are the only thing worth recording. A file that runs as a command is `script`,
`code-quality/style/commenting/jsdoc/applications/script`, which requires a block.

- **A file gets no module-level block by default.**
- **A block summarizing a file's name or exports is the banner `docs/wiki/practices/code-quality/style/commenting/comments.md` bans.**
- **The block exists only for context about the file as a whole that is visible nowhere inside it.**
- **The what threshold is `why-bound`.**
- **The why radius is `repository`, and it has to apply to the file as a whole: the constraint that shaped it, the tool default it deliberately overrides, the reason it exists apart from a neighbor that looks like it should have held its contents.**
- **The opening is the agent vantage, a predicate saying what the file does as a unit: `Configures`, `Registers`, `Wires`.**
- **A barrel file, whose only job is re-export, gets nothing.**
- **The block takes no tags.**
- **`@file` and `@module` are outside the closed tag vocabulary in `docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md`; the block is a plain description in the JSDoc shape.**
- **Never write an index of the file's contents (that is a banner) or a history of the file (what it replaced, when it was split, who asked for it).**

Full rule: .rule-library/code-quality/style/commenting/jsdoc/applications/file.md

rule-card code-quality/style/commenting/jsdoc/applications/functions d8aef0bb7c12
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

rule-card code-quality/style/commenting/jsdoc/applications/record-types a0c6f77078fe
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

rule-card code-quality/style/commenting/jsdoc/applications/script e034add812b4
# The Script (code = `script`, path = `script`)

The thresholds (`name-gap`, `public-surface`, `why-bound`, `none`), the why radius (`repository`),
reach, the vantages and the why sources are defined in the
`code-quality/style/commenting/jsdoc/content` rule under "Thresholds, Reach and Vantage"; the
argument and the registry of every leaf are
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`.

A script is a file that runs as a command, wherever it sits: a module in any `scripts/` directory
that a manifest script, a `bin`, a hook registration or a person runs, and any other module that
runs itself through a shebang or an `import.meta.main` branch. Every script carries a block at the
top, directly below its shebang line where it has one and above the first import, and the block
replaces any `/* */` header the file carried. A module a script imports (a shared CLI helper, a
library the command composes) is not a script; it is `file`.

- **Every script carries a block at the top, directly below its shebang line where it has one and above the first import, and the block replaces any `/* */` header the file carried.**
- **The what threshold is `public-surface`.**
- **The why radius is `repository`, about the command as a whole (the external system it talks to, the failure it guards against, the reason it is run by hand rather than by CI).**
- **The opening is the agent vantage, a predicate saying what running the command does: `Checks`, `Generates`, `Restores`, `Publishes`.**
- **A command taking any flag or positional argument lists every one after the description, under a paragraph reading `Arguments:`, as a bulleted list with one item per argument: the argument in backticks (`` `--fix` ``, `` `<workspace>` ``), a colon, and what supplying it does.**
- **The list is bulleted, never numbered.**
- **A command taking none has no list.**
- **The block takes the `@example` tag, required, one per invocation, each showing the command as it is run (the root script, `yarn workspace <name> <script>`, or a `bin`) and never `node <path>` unless no script runs it.**
- **Every argument appears in at least one example.**
- **No tag other than `@example` is written.**
- **Never write how the command works inside (what it reads first, how it loops, what it writes in which order), which the body states, nor a history of the file.**
- **A shell script takes the same shape as a `#` comment directly below its shebang: the description, the `Arguments:` list where there are arguments, and a `Usage:` paragraph holding one invocation per line.**

Full rule: .rule-library/code-quality/style/commenting/jsdoc/applications/script.md

rule-card code-quality/style/commenting/jsdoc/applications/types d956802f2d8e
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

rule-card code-quality/style/commenting/jsdoc/applications/values 96375bb84f0d
# Values (code = `values`, path = `values`)

The thresholds (`name-gap`, `public-surface`, `why-bound`, `none`), the why radius (`repository`),
reach, the vantages and the why sources are defined in the
`code-quality/style/commenting/jsdoc/content` rule under "Thresholds, Reach and Vantage"; the
argument and the registry of every leaf are
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`.

This category files a binding that holds a value rather than a function: a module-scope constant, a
schema, a class list and a variable inside a body. A block adds only what the value means and why it
is what it is. A literal is a body with nothing to narrate, and a block describing how an expression
computes its result is the same defect as narrating a function.

Three kinds of declaration file elsewhere: an arrow function bound to a constant (`functions`), a
property of an object literal, which is an application only as a declaration object's member
(`record-types|data-shapes|members`, per `code-quality/style/commenting/jsdoc/content`), and a class
field (`classes|properties`).

## Constants (code = `constants`, path = `values|constants`)
- **The definition vantage, `Defines`, applies at either reach and to every value on this page.**
- **At either reach, the literal in prose is never written: `Defines the number ten.` is the initializer restated, and a sentence describing how a computed initializer arrives at its value is the how.**

### Exposed Constants (code = `exposed`, path = `values|constants|exposed`)
- **The what threshold is `public-surface`.**
- **The why radius is `repository` (the outside constraint that fixed the value, or the failure a different value produced).**
- **The opening is the definition vantage, `Defines`, as above.**
- **The block takes no tags.**
- **Never write the literal in prose, as above.**

### Internal Constants (code = `internal`, path = `values|constants|internal`)
- **The what threshold is `why-bound`.**
- **The why radius is `repository`, and it is the whole justification for the block.**
- **The opening is the definition vantage, `Defines`, as above.**
- **The block takes no tags.**
- **Never write the literal in prose, as above, nor a block whose only content is the what.**

## Schemas (code = `schemas`, path = `values|schemas`)
- **The block goes on the schema, once, and the type inferred from it is not an application.**
- **Both schema reaches take the definition vantage, `Defines`, with the boundary in the sentence: as the form submits it, as the api returns it, as the file stores it.**
- **Neither schema reach writes the field list in prose: the fields are the initializer, directly below, and a field that needs a sentence takes a `.describe()` where the library supports it rather than a line in the block.**

### Exposed Schemas (code = `exposed`, path = `values|schemas|exposed`)
- **The what threshold is `public-surface`.**
- **The why radius is `repository` (a rule the schema deliberately does not check and the product reason it does not, or a field shape an outside system dictates).**
- **The opening is the definition vantage, as above.**
- **The block takes no tags.**
- **Never write the field list in prose, as above.**

### Internal Schemas (code = `internal`, path = `values|schemas|internal`)
- **The what threshold is `why-bound`.**
- **The why radius is `repository`, and it is the whole justification for the block.**
- **The opening is the definition vantage, as above.**
- **The block takes no tags.**
- **Never write the field list in prose, as above.**

## Class Lists (code = `class-lists`, path = `values|class-lists`)
- **The what threshold is `why-bound`.**
- **A class list stays in the markup by default, and the trigger for extracting it is never the list: it is an explanation that already had to be written.**
- **The constant exists to carry a why, so a block without one means the constant should not exist either.**
- **The one exception is not an application of this leaf: a group named for the name alone out of a list too long for `cn()` grouping to keep legible, which the class-lists page admits under _A Very Long List May Be Named by Group_ and which takes no block.**
- **The why radius is `repository`, and it is what forced the extraction, held to the styling bar `docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/components.md` fixes: the construction is genuinely nonstandard or complex (a token that resolves to the wrong value under a theme this repository does not own) or changing it without the reason would produce a critical defect: a control that cannot be reached, an interaction that fails silently.**
- **A visual regression is never a why.**
- **The constant exists only where there is no element to own: the utility applies to markup this file does not render, and a decision about an element this file renders belongs on a component that owns it.**
- **The opening is the definition vantage, `Defines`, naming the visual decision (the floor height, the tracking) rather than the utility.**
- **The block takes no tags.**
- **Never translate the utility into English.**
- **A shift clears the bar only when it moves the target of an interaction still in progress: a floor height that stops a remove control sliding out from under the pointer, so the tap lands on another file's, prevents a silent misfire rather than a jump.**

## Local Variables (code = `local-variables`, path = `values|local-variables`)
- **The what threshold is `why-bound`.**
- **The why radius is `repository`, and it is what forced the extraction.**
- **A local variable with a what and no why has no block, and has a name only where the name carries a fact the expression does not.**
- **The opening is the definition vantage, `Defines`.**
- **The block takes no tags.**
- **Never write the expression in prose.**

Full rule: .rule-library/code-quality/style/commenting/jsdoc/applications/values.md

rule-card code-quality/style/commenting/jsdoc/content aa144aeecc5d
# What a Block Says

A documentation block carries two things and refuses a third. Which declarations earn one is decided
per leaf of the taxonomy in
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`; the definitions
those leaves cite are the section _Thresholds, Reach and Vantage_ below. The block's shape is
`docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md`.

## The Three Terms
- **The what is the declaration's job, stated as one sentence.**
- **The why is context no code in the repository states, such as a business rule, a product decision, an external system's constraint, a specification, a fact about production data, an observed failure.**
- **The how is the mechanism (what the unit holds, what it calls, what happens when it runs, how its pieces relate), and it is never written, at any threshold, on any kind of declaration.**

## The What Opens the Block
- **The opening sentence states the what, in the grammatical form the declaration's vantage fixes below (a function opens on a predicate, a property on a noun phrase).**
- **At every vantage the sentence has a subject the reader can identify.**
- **A caption names a thing and withholds the verb: `The subscriber's journey, newest first.` on a function becomes `Loads the calling subscriber's journey, newest first.`, the noun phrase now the object.**
- **An interrogative opener (`Whether`, `Where`, `What`, `Which`, `When`, `How`) or a pronoun opener (`It`, `This`) leaves the reader without a subject.**
- **`Whether` is a defect only where the vantage wanted a verb.**
- **A caption is a sentence missing a verb its vantage required, never one whose vantage never wanted a verb: `The number of milliseconds before the request is abandoned.` on a member is finished.**

## Thresholds, Reach and Vantage
- **Every leaf of the applications taxonomy states two thresholds, earned separately, and the pair decides both whether a block exists and what it may contain.**

### The What Threshold
- **The what threshold is a trigger, not a level.**
- **A `name-gap` declaration may carry a standalone what where the name and the type leave the meaning open.**
- **A `public-surface` declaration may carry a standalone what because the reader cannot see the body, whatever the name's quality.**
- **A `why-bound` declaration never carries a standalone what: the what exists only to open a block a why has already earned.**
- **A `none` declaration never carries a what, no why qualifies either, and the declaration carries no block.**
- **`public-surface` is the threshold of an exposed whole (a function, a class, a type, a contract's method), and of a script, which is a file run as a command.**
- **`name-gap` is the threshold of a part (a member, a parameter, an enum case) and of a class's own private method or static member; a default applied inside a body is such a gap, and `@default` is where it goes.**
- **`why-bound` is the threshold of a module-local declaration, a component props interface, a class list, a local variable, a constructor, a framework-contract export, a component, and the file.**
- **`none` is the threshold of a method written to satisfy a contract, documented once on the contract.**
- **A permitted what is a ceiling, not an invitation.**

### A Description That Restates the Name Is Deleted
- **The floor under every threshold: a description that only restates what the declaration already says is deleted, not improved, and `jsdoc/informative-docs` reports it at `error`.**

### The Why Threshold Is a Radius
- **The why threshold names the boundary the justification must clear.**
- **It is checked by deletion: remove everything inside the boundary and ask whether the sentence could still be known.**
- **A why at the `declaration` radius must not be derivable from this declaration and its own body, and it may still be about other code in the repository.**
- **A why at the `file` radius must not be derivable from anything in this file, and it may still be about other files and packages.**
- **A why at the `repository` radius must not be derivable from any code in the repository, and it may only be about the world outside it.**
- **Every JSDoc leaf sits at `repository`.**

### Reach
- **Reach is a level of the taxonomy, not a modifier: a leaf whose thresholds vary by reach splits into `exposed` and `internal` children, each stating its own pair.**
- **A declaration that is exported, or a public class member, is `exposed`; a module-local declaration, or a private or protected member, is `internal`.**

### The Opening Follows the Vantage
- **The first sentence says what the declaration is from the position the reader stands in when they meet it.**
- **An agent, which the reader invokes and which does something, opens on a predicate whose subject is the declaration.**
- **A value, which the reader reads a value off, opens on a noun phrase naming what the value is.**
- **A slot, which the reader supplies and which settles something when supplied, opens on a noun phrase naming what supplying it settles.**
- **A definition, which the reader refers to as a shape or a fixed quantity, opens on `Defines`, or on `Describes` for a shape mirroring something outside the code.**
- **The test is mechanical: put the declaration's own name in front of the sentence, with the connector its vantage takes, and see whether it parses.**
- **A property opens on a noun phrase.**
- **Name a role, never a syntactic kind.**
- **Three things are fixed: the vantage, the ban on syntactic classifiers, and the floor that no opening restates the name.**

### The Why Comes From Outside the Code
- **The why on any leaf is held to one test no threshold relaxes: no code anywhere tells you this.**
- **A why comes from one of these, and a sentence that cannot name its source is not a why: a business rule; a product decision; an external system's constraint; a specification; a fact about the data in production; a failure that was observed.**
- **None of these qualifies, however phrased: what the body does, in any register; what a framework mechanism does; what another file does with this declaration; what another package does; what the type already says.**
- **Delete the repository and ask what survives.**
- **Then ask what the reader would get wrong without it.**

### A Block Attaches to the Narrowest Thing It Is About
- **A parent (a component, a class, a function, a file) carries a block only for what nothing inside it can own.**
- **An explanation about one prop or one field belongs on that member, inside the props interface or the type.**
- **An explanation about one value inside the body belongs on a named constant, extracted to carry it.**
- **An explanation about one element in the markup belongs on the component that renders that element.**
- **An explanation about one method's contract belongs on that method, never the class.**
- **An explanation about one parameter belongs on that parameter's `@param`.**
- **An explanation about nothing narrower than the whole belongs on the parent, and only here is the parent's block right.**

### A Block That Rescues a Name Is a Defect
- **When a block is needed to say what a declaration does, the response is a rename.**
- **A floor, not a ceiling: a block that clears its leaf's thresholds is never removed for being unrequested.**
- **Never volunteered: a block is written because the declaration being changed earns one, never because a file looked undocumented.**
- **Unless explicitly requested, never add a file-level block to a file that has managed without one (a script excepted, which requires one), and never add a block to a declaration the change does not touch.**
- **A declaration being added or modified takes the block its leaf earns.**
- **Where an untouched file or declaration genuinely warrants a block, say so and let the developer decide.**

## The Why Carries Only What the Code Cannot Say
- **A sentence a competent reader could derive from the code (the lines in front of them, or any other file in the repository) goes.**
- **Implementation narration is the how wearing the why's clothes: prose restating the mechanism in better English than the code.**
- **A paragraph none of whose sentences survive was narration whatever its subject.**

## The What Line Stands or Falls With the Why
- **Wherever the what does not stand alone, a block is what-plus-why or it is nothing.**
- **When the why fails the test, the whole block goes, opener included: trimming a narrated block back to its opening line is the wrong repair every time.**
- **When the why survives, the what stays even though it is redundant.**

## Nothing That Can Go Stale Without a Code Change
- **A block never carries information whose correctness is owned outside the file, on the terms `docs/wiki/practices/code-quality/style/commenting/comments.md` sets for a comment.**
- **Historical context of every kind is left out: the bug it fixed, the incident that motivated it, what the code replaced, who asked for it, when it landed.**
- **Comparative phrasing, such as "a flatter version of the previous config", fails the same test.**
- **What a block says is what the declaration is and why it is shaped that way _today_.**

## A Block Is Only as Specific as Its Point
- **A block states a fact only as specifically as its purpose needs.**
- **A specific that is the block's point stays: a threshold the code enforces, or an external constant.**

## A Block States Behavior Exactly
- **A block that is approximately true is worse than none: the wrong verb, a condition stated as an outcome, an error path left out.**
- **Changing described behavior means changing the block in the same edit; a block left behind is a defect that change introduced.**

## Ordering and Paragraphs
- **Write formal English, complete per `docs/wiki/practices/documentation/complete-sentences.md`.**
- **The first paragraph always states what the declaration does.**
- **Whatever else the reader needs (business context, a rationale, an edge case) follows in its own paragraph, separated by a blank line and never woven into the opening sentence, each further concern taking a paragraph of its own.**
- **A block is prose, not a list of observations.**
- **A paragraph holds two to four sentences, then a break.**
- **Past four sentences, break; two one-sentence paragraphs in a row want joining unless the ordering rule separated them.**
- **A block earns length by having more to say, never by saying the same thing at greater length.**
- **Four prose habits are banned by name:**
- **The aphorism is banned: a framing sentence that sounds like a thesis and states no fact, such as `Every constraint on a likeness is finally a constraint on what may appear beside it.`**
- **Stacked asides are banned: one parenthetical mid-sentence is fine, and two turn the sentence into a puzzle the reader reassembles.**
- **The inversion is banned: a subordinate clause front-loaded and the subject withheld.**
- **State the purpose as a purpose rather than leaving the reader to work out which sentence was the point.**
- **The literary closer is banned: a final flourish restating what the block already said in better clothes, such as `Order, in the end, is a local matter.`**

### A Discrete Set Inside a Block Is a List or a Table
- **No scattered fragments.**
- **A sentence opens on a capital letter, never on a code reference.**
- **Use a numbered list for a discrete set under one umbrella.**
- **The introducing sentence of a numbered list may be the what itself, where the items are the declaration's purpose.**
- **The bold term of a numbered list item names a case: a frame the component renders in, a state the value takes, a branch the caller can be on.**
- **Items that are not cases take no term: two properties of one behavior are a plain list.**
- **Use a table where the content is two-dimensional or comparative.**
- **A sentence above a table says what it holds, ending in a colon, on the same terms as a list's.**
- **Every line of a table stays within 100 characters, with cell text shortened to fit (brevity over formal sentences inside a cell, as long as the meaning survives) and never the table abandoned and never a table that overflows.**

## A Block Annotates a Declaration
- **It annotates a declaration.**
- **A declaration object is the one literal whose properties are declarations.**
- **Link, do not quote.**
- **Document members on the members.**

## Referencing a Construct With `{@link}`
- **Use `{@link}` liberally, for a concrete construct (a type, an interface, a class, a component, a function, a method, an enum, a constant) whether declared here, imported, or defined in a third-party package.**
- **A primitive or built-in shape (`string`, `number`, an inline object shape) never takes a link.**
- **A noun with no construct behind it is worth a second look: sometimes the thing has no name and should get one, per `docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/index.md`; where it genuinely has none (the viewport, the reader, the split), plain prose is correct.**
- **The reference does not have to resolve.**

## Citing a Source With `@see`
- **`@see` cites a resolvable construct whose own documentation carries the explanation, with a sentence saying what the reader will find there.**
- **A URL is never cited: a specification or vendor page is an external reference, and the constraint the code answers to is stated in the block.**
- **An argument is written once, on the declaration that owns it.**
- **A documented type is cited, never re-described.**
- **A citation for the declaration is `@see`; a reference inside a sentence is `{@link}`, which the sorter never touches, so `…using the casing {@link FormatNameOptions} selects.` stays in its sentence while `@see {@link FormatNameOptions} for the options available.` lands at the head.**

Full rule: .rule-library/code-quality/style/commenting/jsdoc/content.md

rule-card code-quality/style/commenting/jsdoc/format 7ad5d0ecb076
# Format

Two multi-line block shapes exist in TypeScript and JavaScript, and they are deliberately opposites.
A block whose delimiters sit alone is a **doc**; a block whose text hugs its delimiters is a
**comment**. Whether a block should exist is
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`; what its prose says
is `docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md`.

## The Bare-Block Shape
- **A multi-line block that is not JSDoc uses the bare-block shape: no aligned `*` prefix, text opening beside the `/*`, continuation lines indented three spaces so they align with that text, and `*/` closing the last line of text.**
- **The `*/` gets a line of its own only when appending it would breach 100 characters.**

## The JSDoc Shape
- **A block is always multi-line: `/**`alone on its line, an aligned`_`on each line,`_/` alone on its line, and a single-line block (`/** The user's name. \*/`) is disallowed.** Text never shares a line with a delimiter.
- **The description lives in the body, never behind a `@description` tag, and it begins with a capital and ends with `.`, `?`, `!` or a backtick, and so does every tag description.**
- **One blank line before the first tag.**
- **Tag order is `@see`, `@type` and `@typedef`, `@template`, `@param`, `@property`, `@example`, `@throws`, `@returns`, `@deprecated`, with a blank line between the groups, none between consecutive `@param` tags, and one between consecutive `@example` tags.**
- **No hyphen sits between a tag's name and its description.**
- **A brace-wrapped `{Type}` goes on every `@param`, `@property` and `@returns` written, exactly as `@throws` names its error type.**
- **A tag description that does not fit starts below its tag, indented two spaces, rather than beside it.**
- **The tag vocabulary is closed: that sequence plus `@default` is the working set, and the 56-tag legacy vocabulary (`@author`, `@since`, `@todo`, `@summary`, `@private` and the rest) is disabled wholesale through `jsdoc/check-tag-names`.**

### A Tag Description That Does Not Fit Starts Below the Tag
- **A description that fits stays on the tag line.**
- **A description that does not fit starts on the next line, indented two spaces past the `*`, with every continuation line holding that indent, and it never opens beside the tag and spills.**
- **A `@property` tag behaves as a `@param` tag does.**
- **A `@param` tag keeps the type and the parameter name on the tag line.**
- **A `@returns` tag keeps the type on the tag line, and nothing else; a `@throws` tag keeps the error type on the same terms.**
- **A `@deprecated` tag keeps nothing on the tag line, since it carries neither a type nor a name.**

### An Optional Parameter Is Bracketed
- **A parameter the signature marks optional is bracketed (`[options]`) and its type is written without the `| undefined` the signature implies.**
- **A parameter with a default carries it inside the brackets, `[casing='title']`, the one place a default appears on a function; a member's default is `@default`.**
- **A signature that gains a `?` gains brackets in the same edit.**

### The `@template` Tag Documents a Type Parameter
- **A generic declaration's type parameters take `@template`, one tag per parameter, after the description and before `@param`.**
- **The tag takes no brace-wrapped type, and the constraint lives in the signature's `extends` clause.**
- **Write a tag for a parameter whose intent the name and the constraint leave open, and omit it where they do not; if one type parameter is documented, all of them are.**
- **A tag that only expands the name (`@template T The type T.`) is the informative-docs failure in tag form and comes out.**
- **A type parameter is never named in body prose instead of a tag.**

### The Type Annotation Is a Deliberate Reversal
- **Updating the annotation is part of changing the signature.**

### One `@example` per Example, Separated by a Blank Line
- **A block showing more than one usage carries one `@example` tag per example, never one tag holding several samples, and consecutive `@example` tags are separated by a blank line.**

### Tags Are Not Required, Only Consistent
- **Include a tag where it adds something the signature does not; omit it where it would only restate the signature.**
- **If one parameter is documented, all of them are.**

## No Markup Inside a Block
- **`<p>`, `<b>`, `<pre>` and an HTML-escaped code sample are all disallowed.**
- **A blank line separates paragraphs, an `@example` tag carries a sample, backticks mark a literal, and `{@link}` marks a construct.**

## Line Length
- **A doc respects the 100-character limit a comment does, packed close to it before wrapping rather than wrapped early.**

## Applying the Convention
- **Write a block multi-line from the start.**
- **The single-line ban binds every block: the backlog is cleared, and no workspace is exempted.**

Full rule: .rule-library/code-quality/style/commenting/jsdoc/format.md

rule-card documentation/complete-sentences 6664b6ed30d5
# Complete Sentences

Every sentence in this repository states a subject and a finite verb, in every markdown document,
comment and JSDoc block. Terseness is no exception: a brief page is written in short complete
sentences rather than in labels.

## The Test
- **Point at the subject, then at the verb, and rewrite a line where you cannot point at both, rather than defending it.**
- **Read a line aloud with the heading above it covered, because a fragment stops making sense when the heading that carried its subject is hidden.**

## The Four Shapes
- **Rewrite every fragment of these four forms (the verbless label, the orphaned participle, the appositive dump and the dangling continuation) as a complete sentence.**

## An Enumeration Says Something About What It Lists
- **Say what the document does with a list of things, since a list is not a statement about them.**
- **Say what the list is: what the document describes, what order it puts the items in, what they produce, or why they are grouped.**

## A Sentence Does Not Point Outside Itself
- **Never let a sentence point outside itself with `here`, `this`, `that`, `these`, `them` or `above`, words that borrow their meaning from text the reader may never have read.**
- **Distrust a word that would still parse with the paragraph above it deleted, while meaning something different.**

## Brevity Is Not a License
- **A list item that is not a sentence takes no period**, and `docs/wiki/practices/documentation/prose-style.md` sets that form.
- **A table cell carries a value rather than prose, so it is written as a value.**
- **A heading is a label by design**, and it is the one place a noun phrase is correct.
- **Write everything outside those three constructions in sentences, because it is prose.**
- **Never defend a fragment in a runbook, a table cell, a heading or a commit subject by saying the reader is mid-task.**

## Second Person Belongs to Instructions
- **Each step is an imperative, per `docs/wiki/practices/documentation/prose-style.md`.**
- **A sentence about the reader that is not a step names them as `you`, never in the third person.**
- **Write every other document in a declarative register, where the subject is the thing being described rather than the person reading about it.**

## Applying the Convention
- **Apply the test while the sentence is written.**

Full rule: .rule-library/documentation/complete-sentences.md

rule-card documentation/durable-statements b3b30f916595
# Durable Statements

State a fact only as specifically as the sentence's purpose needs. A specific that nothing generates
or checks goes false on an ordinary change, so replace it with the general statement unless the
specific is the sentence's point.

## Where It Reaches
- **This rule reaches every page under `docs/wiki/` and every rule under `.rule-library/`.**
- **This rule reaches every comment and every JSDoc block** in source, in each file type the comment rules govern.
- **This rule does not reach `docs/engineering-journal/`, `docs/protocols/` or `docs/business/`**: a plan, a specification, a design document, a decision record or a protocol is dated by nature and keeps its counts and figures.

## The Specifics That Go Out of Date
- **Generalize a count of things, an enumeration, a version number, a date or a line number, a byte or time figure, a word that dates the sentence, a named list of sibling files and a claim about what another file does, unless a tool produces or checks it.**

## The Test
- **Ask whether the next ordinary change to the thing described makes the sentence false** without anyone touching the sentence.
- **Where it does, and the specific is not the point, generalize**: say what kind of thing it is, that there are several, or what the code enforces.

## When a Specific Stays
- **A specific stays only where it carries the sentence's point.**
- **A specific that stays is held true by a tool** that produces or checks it: a generated table, a validator, `yarn docs:paths:check`, a spec that pins it.
- **A specific nobody can hold true by a tool is put to the developer rather than written**, who decides whether a tool holds it or the sentence generalizes.

Full rule: .rule-library/documentation/durable-statements.md

rule-card documentation/prose-style f8ffb4ba2ab0
# Prose Style

This rule sets how documentation prose is written, wherever it appears. The upstream calls this
repository declined are listed at the end, so nobody "fixes" toward them.

## The Surfaces This Reaches
- **Voice, Precision, AI-Generated Tells and Lists reach a comment or a block unchanged.**
- **Structure, Comparisons, Examples and Links, Placeholders and Naming do not reach a comment or a block, because they are about a document.**
- **Nothing in this rule is a reason to write a block.**

## Voice
- **Write in the active voice.**
- **Write in the present tense, unless describing genuinely future behavior.**
- **Write steps in the imperative: `Run the seed`, not `You will need to run the seed`.**
- **Never write `easy`, `simple`, or `quick`: if it were, the sentence would not need to say so.**
- **Never write filler: `very`, `just`, `really`, `simply`.**
- **Never ask a rhetorical question.**
- **Never write an em dash (the character U+2014), in prose, in a comment or in a docstring.**
- **A clause an em dash would set off is its own sentence, follows a colon, or sits in parentheses or commas.**
- **A table marks an empty cell with a plain hyphen (`-`), never an em dash.**
- **The ban reaches new text and text a change already edits.**

## Precision
- **Earn every detail: cut a number, name, or implementation detail that does not change what the reader does or understands.**
- **What survives is exact, with no weasel words (`significantly`, `many`, `often`, `typically`, `generally`) and no vague quantifiers (`near-zero`, `sub-second`, `most requests`).**
- **Give the figure and where it came from.**
- **Use an imprecise phrase ("minutes rather than seconds", "an order of magnitude") for a figure that would need re-measuring to stay true.**
- **Give the exact figure only where it is stable, where it is the point, or where a command beside it produces it.**
- **The second-read test: every sentence parses in one read at speech pace, naming its subject, its action and the consequence, and one that needs a second pass is rewritten.**

## AI-Generated Tells
- **Never write summary-style transitions recapping the previous paragraph (`With this setup complete, …`).**
- **Never write stop-start fragments splitting one dependent idea into choppy sentences.**
- **Never write spec-sheet voice that reads like a datasheet (`provides`, `is configurable`, `is explicitly labeled`).**
- **Never write cold-open body paragraphs with no antecedent.**
- **Never write personified artifacts performing human-physical actions.**
- **Never write reused template framing not specific to the page (`The question most teams face is whether …`).**

## Structure
- **A heading carries its own subject, in every markdown file the rule trees included: `Caveats when self-hosting`, never a bare `Caveats`.**
- **Every major section opens with the sentence that carries its point.**
- **Acronyms are spelled out on first use: `Content Security Policy (CSP)`.**
- **A paragraph covering two ideas is split.**
- **Every term is defined on first use, with a link to the page that owns it.**

### Headings Carry Structure, and Bold-Lead Paragraphs Do Not
- **Use sub-headings over bold-lead paragraphs.**
- **Content goes between a parent and its first child.**
- **A group heading carries an overview.**

## Lists
- **Three or more list-shaped items become a list, introduced with a colon.**
- **In the bold-term form, the description opens in lowercase.**
- **Put no periods on items that are not full sentences.**

## Comparisons
- **A document shows a comparison as a table or a diagram, never as paragraphs.**
- **A table has one row per item and one column per attribute.**
- **Prose stays right for a single fact, for steps that run in order, and for the reason something is so.**
- **A change that edits a paragraph comparing items converts it**, and a page the change does not touch is never swept, per `docs/wiki/practices/workflow/change-scope.md`.

## Examples and Links
- **Never end a document with a pointer to "the full example file": the document carries what the reader needs (`docs/wiki/practices/documentation/code-examples.md` governs the blocks themselves).**
- **Anchor text names the destination.**
- **A bare URL is never anchor text, and neither is `here` or `link`.**

## Placeholders and Units
- **Text placeholders for a value written into an example (a token, a key, an ID, a secret) are descriptive `snake_case`: `your_access_token_here`, never `<TOKEN>`, `xxx`, `your-token`, or `ABC123`.**
- **Number placeholders count up: `1234567890123`.**
- **Data sizes and durations take a space and the unit's case: `64 KB`, `200 ms`; bare seconds are `30s`.**
- **Counts are numerals: `8 deployments`, not `eight`.**

## File Naming
- **Markdown files are named in hyphen-case.**
- **`README.md` and `index.md` keep their conventional names and are never renamed.**

## Tone by Division
- **A page under `wiki/practices/` is argued: it states the rule and makes the case.**
- **A rule under `.rule-library/` is stated: the requirement, dense by form, per `documentation/rule-library-voice.md`.**
- **A page under `wiki/reference/` is neutral and quotable.**
- **A runbook inside `reference/` is terse and direct, because the reader is mid-task.**
- **Terse means short sentences rather than fragments.**

## What a Tool Backstops and What This Rule Carries
- **Prettier, CSpell and `docs:structure:check` hold wrapping, spelling and section length, so this rule asks for none of them.**
- **This rule carries voice and the tells, which no tool reads.**
- **The markdown scope is `**/\*.md`.** The repository holds no `.mdx` file, and a glob for one would attach to nothing.

## Deliberate House Calls (not adopted from upstream)
- **Prose hard-wraps at 100 (`.prettierrc.yaml` `proseWrap: always`); GitHub-rendered bodies are the one exception (`docs/wiki/practices/workflow/pr-descriptions.md`).**
- **Headings stay Title Case.**
- **The wiki argues in a declarative register, with no mandatory `you`, no required contractions and no sentence-length cap.**
- **Straight quotes and three-dot ellipses stay; curly quotes and non-breaking spaces are grep-hostile in source.**

Full rule: .rule-library/documentation/prose-style.md
