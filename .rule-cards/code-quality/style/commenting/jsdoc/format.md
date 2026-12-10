<!-- Generated from .rule-library/code-quality/style/commenting/jsdoc/format.md by `yarn rules:build` — edit the library file, never this one. Rule body: 7ad5d0ecb076 -->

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
