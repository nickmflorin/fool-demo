<!-- Generated from .rule-library/code-quality/style/commenting/stylesheets/applications.md by `yarn rules:build` — edit the library file, never this one. Rule body: 2a0a2eb60cb3 -->

# Stylesheet Applications

The thresholds (`name-gap`, `public-surface`, `why-bound`, `none`), the radii (`declaration`,
`file`, `repository`), the vantages and the why sources are defined in
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`; what a stylesheet
changes about them is `docs/wiki/practices/code-quality/style/commenting/stylesheets/content.md`.

A position takes a **doc** or a **comment**, never both, and the delimiter follows from it: `/** */`
or `///` for a doc, `/* */` or `//` for a comment. A doc carries a what and, where one clears the
radius, a why. A comment carries a why and nothing else, held to
`docs/wiki/practices/code-quality/style/commenting/comments.md`.

## The Taxonomy
- **Each position takes the form its row names: `declarations` and `at-rules|imports` take a comment, and every other path takes a doc.**
- **The two comment leaves sit at the `declaration` radius: their why may be about other code in the repository, the relationship between declarations that no single name spans.**

## The File (code = `file`, path = `file`)
- **A blank line follows it: a doc with no blank line beneath it belongs to the statement it sits on.**
- **The what threshold is `name-gap`.**
- **The why radius is `repository`, about the file as a whole: the scheme its rule sets follow, the constraint that shaped it.**
- **The opening is the agent vantage, as in `Defines`, `Styles` or `Imports`.**
- **The file's doc takes no tags.**
- **Never write an index of the file's selectors, which is a banner, and never write the file's history.**

## Rule Sets (code = `rule-sets`, path = `rule-sets`)
- **Neither rule set leaf takes tags, and neither translates its declarations into English.**

### Token Rule Sets (code = `tokens`, path = `rule-sets|tokens`)
- **The what threshold is `name-gap`, nearly always met, because the selector names a scope and not which group of tokens the block holds.**
- **The why radius is `repository` (a design source the values are pinned to, or a perceptual fact that fixed them).**
- **The opening is the definition vantage, `Defines`.**

### Style Rule Sets (code = `styles`, path = `rule-sets|styles`)
- **The what threshold is `name-gap`, met where the selector does not name the element's role: a class named for a component already does, a compound or structural selector usually does not.**
- **The why radius is `repository` (the browser behavior, the specification or the accessibility requirement that forced a declaration no class name would suggest).**
- **The opening is the agent vantage, `Styles`.**

## Declarations (code = `declarations`, path = `declarations`)
- **The what is never written: the property's name and value are the what, so the position takes a comment.**
- **The why radius is `declaration`.**
- **The comment opens on its why.**
- **The comment takes no tags.**
- **Never write the value read aloud, nor the arithmetic of an opaque value.**
- **A comment a tool reads is the one exception, as a pragma is in a node file.**

### Keyframes (code = `keyframes`, path = `at-rules|keyframes`)
- **The what threshold is `name-gap`, met where the animation's name does not say what moves.**
- **The why radius is `repository` (a timing pinned to a design source, or a motion constraint such as a vestibular one).**
- **The opening is the definition vantage, `Defines`.**
- **The doc takes no tags.**
- **Never translate the keyframe stops into English.**

### Layers (code = `layers`, path = `at-rules|layers`)
- **The what threshold is `why-bound`.**
- **The why radius is `repository` (the external stylesheet whose specificity decided where a layer sits).**
- **The opening is the definition vantage, `Defines`.**
- **The doc takes no tags.**
- **Never restate the order.**

### Theme Blocks (code = `theme`, path = `at-rules|theme`)
- **The two theme block leaves split on what the lines hold, never on the keyword: a block whose every line maps an existing token onto a theme name is a mapping, and a block declaring any value of its own is a registration.**
- **Both theme block leaves take no tags.**

#### Theme Registrations (code = `registrations`, path = `at-rules|theme|registrations`)
- **The what threshold is `name-gap`.**
- **The why radius is `repository` (a design source the values are pinned to, a specification that fixed a unit, or a product decision about where a layout steps).**
- **The opening is the agent vantage, `Registers`.**
- **Never write the values read aloud.**

#### Theme Mappings (code = `mappings`, path = `at-rules|theme|mappings`)
- **The what threshold is `why-bound`.**
- **The why radius is `repository` (a token deliberately left unmapped, or mapped under another name, and the outside reason it is).**
- **The opening is the agent vantage, `Maps`.**
- **Never write a sentence saying the block maps the tokens, which the block is.**

### Imports (code = `imports`, path = `at-rules|imports`)
- **The what is never written: the import names what it brings in, so the position takes a comment.**
- **The why radius is `declaration`.**
- **The comment opens on its why.**
- **The comment takes no tags.**
- **Never write a comment labelling each import, which is a banner.**

## Sass Members (code = `sass-members`, path = `sass-members`)
- **A Sass member whose name begins with `-` or `_` is private to its module and is `internal`, and every other member is `exposed` to whatever `@use`s it.**
- **A Sass member opens as follows: the definition vantage, `Defines`, on a `$variable`; the agent vantage on a `@mixin` or a `@function`, a predicate such as `Clamps` or `Converts`; and `Styles` on a `%placeholder`.**
- **A Sass member takes `@param` on every parameter of a mixin or a function that documents one, `@content` on a mixin that takes a content block, and `@return` on a function, in the order and shape `docs/wiki/practices/code-quality/style/commenting/stylesheets/format.md` fixes.**
- **Never write the body read aloud (what the mixin emits, how the function computes).**

### Exposed Members (code = `exposed`, path = `sass-members|exposed`)
- **The what threshold is `public-surface`.**
- **The why radius is `repository`: the outside constraint a value or a computation answers to.**
- **An exposed member takes the opening, the tags and the prohibition set out above.**

### Internal Members (code = `internal`, path = `sass-members|internal`)
- **The what threshold is `why-bound`.**
- **The why radius is `repository`, and it is the whole justification for the doc.**
- **An internal member takes the opening, the tags and the prohibition set out above.**

### Parameters (code = `parameters`, path = `sass-members|parameters`)
- **The what threshold is `name-gap`.**
- **The why radius is `repository`.**
- **The opening is the slot vantage, a noun phrase naming what supplying it settles.**
- **The tag is `@param`, with a brace-wrapped type.**
- **Never restate the name with its type.**

## Filing the Ambiguous Cases
- **A rule set holding custom properties and anything else is `rule-sets|styles`.**
- **A conditional group rule (`@media`, `@container`, `@supports`) is filed by what it wraps.**
- **A Tailwind `@utility` or `@custom-variant` is `rule-sets|styles`**, opened on `Styles`.
- **A nested rule set is filed as a rule set**, whatever its depth.

## What Is Never an Application
- **A single selector in a selector list is never an application.**
- **A value inside a declaration is never an application.**

Full rule: .rule-library/code-quality/style/commenting/stylesheets/applications.md
