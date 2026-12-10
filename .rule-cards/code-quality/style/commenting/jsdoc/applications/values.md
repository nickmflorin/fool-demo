<!-- Generated from .rule-library/code-quality/style/commenting/jsdoc/applications/values.md by `yarn rules:build` — edit the library file, never this one. Rule body: 96375bb84f0d -->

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
