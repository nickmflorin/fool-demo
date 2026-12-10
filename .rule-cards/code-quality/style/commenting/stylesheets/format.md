<!-- Generated from .rule-library/code-quality/style/commenting/stylesheets/format.md by `yarn rules:build` — edit the library file, never this one. Rule body: d820ddbbf217 -->

# Format

A stylesheet has a doc and a comment, as a node file does, and the delimiter says which one a reader
is looking at. Where each attaches is
`docs/wiki/practices/code-quality/style/commenting/stylesheets/applications.md`; what a doc says is
`docs/wiki/practices/code-quality/style/commenting/stylesheets/content.md`.

- **A CSS doc is `/** _/`in the guttered shape, and a CSS comment is`/_ \*/`.\*\*
- **A CSS stylesheet never carries `/*! */`.**

## The Doc Shape in CSS
- **A CSS doc puts `/**`alone on its line, an aligned`_`on each line of text, and`_/`alone on its line.** It is the JSDoc shape of`docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md`, with no tags.
- **A tag is never written in a CSS doc.**
- **Text never shares a line with a delimiter, and a single-line `/** … \*/` is disallowed.\*\*

## The Comment Shape in CSS
- **A CSS comment takes the bare-block shape.**
- **The closer takes a line of its own only when appending it would breach 100 characters.**

## The Forms in SCSS and Sass
- **A doc is `///`, on every line of the doc, at every position a doc attaches.**
- **A comment is `//`, on its own line above what it is about.**
- **No block form is written in SCSS or Sass: not `/* */`, not `/** _/`and not`/_! \*/`.\*\*
- **`/*!` is never written in CSS either.**

### The SassDoc Tags
- **The working set of tags is closed: `@see`, `@param`, `@content`, `@return`, in that order.**
- **One blank `///` line sits between the description and the first tag and between tag groups.**
- **A mixin or a function that documents one parameter documents all of them, and every `@param` and `@return` carries a brace-wrapped type.**
- **A tag description that does not fit starts on the next line, indented two spaces.**

## Where a Doc or a Comment Sits
- **A doc or a comment sits on its own line, directly above what it is about, and never at the end of a declaration's line.**
- **A space always follows the opener: `/* `, `// `, `/// `.**
- **A comment a tool reads keeps the position the tool reads it from.**

## Line Length
- **A doc is held to the 100-character limit `docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md` sets for a JSDoc block, packed close to it before wrapping and wrapped by hand.**

Full rule: .rule-library/code-quality/style/commenting/stylesheets/format.md
