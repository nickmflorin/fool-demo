# Commenting

This module governs everything written in a file that is not code: the comments every language has,
and the formal documentation TypeScript, JavaScript and stylesheets attach to a declaration. The two
are different artifacts with different rules, and this module exists to keep them apart.

## Sections

1. [Comments and Deferred Work](./comments.md): The contract binding every comment in every file
   that can hold one, covering why and never what, nothing that goes stale, no banners and no
   deferred work
2. [JSDoc](./jsdoc/index.md): Code documentation in TypeScript and JavaScript, covering which
   declarations earn a block, what it may say, and the shape it takes
3. [Stylesheets](./stylesheets/index.md): Code documentation in CSS, SCSS and Sass, covering where a
   doc attaches and where a comment does, what each may say, and the delimiter each takes

## Structure

Child modules at this level are `[form]/`, one per form of code documentation that takes more than a
single page to state, named for the form or, where a family of languages has no single name for its
documentation, for the family. A further case of a form already here is a page inside it, never a
sibling at this level.

## Content

The division is by **form**, and it is not the same division in every language. A YAML file has one
form of non-code writing and TypeScript and CSS have two each, so the word `comment` does not mean
the same thing in both. That distinction is the one the rest of this page fixes, because every page
in this module depends on it.

### What Belongs Here

This module defines the two forms and the terminology that separates them, sets which file types
each form reaches and the rules governing each, and records the positions it declined from its
upstream.

### What Does Not

Three neighboring subjects have pages of their own:

- **Prose in a Markdown document**, which is the document itself rather than a comment on it:
  [documentation/](../../../documentation/index.md)
- **The ESLint disable directive**, a directive that happens to be written as a comment:
  [directive](../../guardrails/eslint.md)
- **How a long string wraps**: [Strings](../strings.md)

## Two Forms, and the Line Between Them

A **comment** is text the language ignores, attached to nothing. It sits beside code and the
compiler, parser or runtime discards it.

**Code documentation** is text attached to a **declaration**, in a form a reader can tell from a
comment. In TypeScript and JavaScript that form is JSDoc: a `/** */` block above a declaration,
which the editor surfaces on hover, the linter holds to a shape, and an agent reads as the
declaration's contract. In a stylesheet it is a guttered `/** */` block in CSS and a `///` block in
SCSS and Sass, which no tool in this repository reads, and which the delimiter alone sets apart.

The line matters because the two are held to opposite standards. A comment is a last resort, and the
strongest thing this corpus says about one is to find somewhere else to put it. A JSDoc block is the
somewhere else. Writing about both under one word produces rules that contradict each other: "avoid
these" and "write these where they are earned" cannot both be advice about the same artifact.

## The Word `comment` Splits on the File Type

The split is a terminology contract, and it binds every page in this module, every rule mirrored
from them, and every review comment written against this repository. What `comment` means turns on
which of three kinds of file it sits in:

1. **In a Non-Node File**: every comment form the language has is a comment
2. **In a Node File**: `comment` is the informal form alone, and never JSDoc
3. **In a Stylesheet**: `comment` is the informal form, and a doc is a form of its own, told apart
   by its delimiter

### In a Non-Node File

`comment` means what it has always meant. Python, Go, YAML, TOML, Markdown, Dockerfiles, shell
scripts, SQL: every form of comment the language has is a comment, and
[Comments and Deferred Work](./comments.md) governs all of them without qualification. A stylesheet
is the one exception, and [In a Stylesheet](#in-a-stylesheet) states it.

### In a Node File

`comment` is strictly the informal form, and never JSDoc. Node files are the ones the TypeScript and
JavaScript toolchain compiles: `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`, `.mts` and `.cts`.

| In a node file          | Means                                                     |
| ----------------------- | --------------------------------------------------------- |
| A **comment**           | `//`, or a `/* */` block that is not JSDoc. Nothing else. |
| **JSDoc**, or **a doc** | A `/** */` block attached to a declaration                |

```typescript
// A comment. The line form, attached to nothing, ignored by the compiler.

/* A comment. The block form, in the bare-block shape, and still attached to nothing. */

/**
 * Not a comment. This is a doc: it annotates the declaration beneath it, and the editor surfaces it
 * at every use of that name.
 */
export const ReminderDispatchRatePerSecond = 10;
```

### In a Stylesheet

`comment` is the informal form, and a doc is a form of its own. A `.css`, `.scss` or `.sass` file
has declarations that nothing names (`:root`, `.dark` and `@theme inline` say where their contents
apply and not what those contents are), so the split a node file makes is worth making here too, and
the delimiter is what carries it:

| In a stylesheet | CSS                              | SCSS and Sass                  |
| --------------- | -------------------------------- | ------------------------------ |
| A **comment**   | `/* */`, in the bare-block shape | `//`                           |
| **A doc**       | `/** */`, with a `*` gutter      | `///`                          |
| Never written   | `/*! */`                         | `/* */`, `/** */` and `/*! */` |

```css
/**
 * Not a comment. This is a doc: it says what the anonymous rule set beneath it is.
 */
:root {
  /* A comment. The bare-block shape, above one declaration, carrying a why and nothing else. */
  --alpha-muted: 0.3;
}
```

In CSS the two share a syntax and differ in shape, exactly as the bare block and JSDoc differ in a
node file. In SCSS and Sass the forms differ in behavior as well: Sass drops `//` and `///` at
compile and carries `/* */` into the stylesheet the browser downloads, which is why a Sass source
writes neither `/* */` form. [Stylesheets](./stylesheets/index.md) states where each form attaches
and what it may say.

### The Sanctioned Names

The JSDoc block goes by one canonical term and a set of alternates, none of which is the bare word
`comment`:

- **JSDoc** is canonical, as a mass noun (`JSDoc on the interface`) and with a head noun
  (`a JSDoc block`, `a JSDoc comment`).
- **A doc**, **docs**, **code docs**, **code documentation**, **formal documentation** and **doc
  string** are all correct and are used where they read better.

`a JSDoc comment` is the one place the word `comment` may attach to a doc, and it is unambiguous
because `JSDoc` qualifies it. The bare word never refers to one.

```text
Correct: the artifact is named, so a reader knows which set of rules applies.
  The block is a doc, so it is held to the applications threshold.
  Delete the comment above the filter and put a doc on the constant instead.
  A JSDoc comment on an internal helper needs a why.

Disallowed: `comment` used for a doc in a node file, which collapses the two rule sets.
  The comment on the interface should say what null means.
  Add a comment above the exported function describing what it does.
```

### Why the Split Is Worth the Words

Three failures come from using one word for both, and all three are recurring rather than
hypothetical:

- **A rule reaches the wrong artifact.** "Comments record why, never what" is correct about comments
  and wrong about docs, where the what is the opening sentence and is required. Stated with the bare
  word in a node context, the rule bans the thing the corpus asks for.
- **The extraction gate inverts.** Extraction moves an explanation off a comment and onto a doc.
  Written as "move the comment onto a declaration", it reads as relocating the same artifact rather
  than converting one into another, and the point of the move is lost.
- **A review comment lands ambiguously.** "This comment restates the name" is a finding about a doc
  or about a comment, and the fix differs: a doc that restates the name is deleted, and a comment
  that restates the name may need to become a doc.

## Other Languages Have Documentation Too

A Python docstring is not a comment either. It is a string literal the interpreter binds to the
object, read by tooling exactly as JSDoc is, and it is documentation on the same reasoning that
makes a JSDoc block documentation.

Nothing in this module governs it. [Comments and Deferred Work](./comments.md) reaches Python
comments (the `#` form) and stops there, and no page in this repository states a docstring
convention. That is a gap rather than a decision, and it is recorded on this page so that nobody
reads the silence as permission to treat a docstring as a comment.

## Positions Declined From Clean Code

Like [Prose Style](../../../documentation/prose-style.md), which records its declined upstream
calls, this module was checked against Robert C. Martin's _Clean Code: A Handbook of Agile Software
Craftsmanship_ (Prentice Hall, 2008), in its chapter on comments and the comment heuristics of its
closing chapter. Six of the book's positions were declined, each because a committed convention
already decides the question the other way, and recording them is the point: without this list, the
next reader of the book "fixes" the module toward it.

- **TODO comments** (p. 58): the book allows a "to do" note; [Comments](./comments.md) bans them in
  every file, because a TODO is invisible to planning, assigned to nobody, and outlives the context
  that motivated it. That an editor can find them is an argument about locating them, not acting on
  them.
- **Legal and file-header comments** (p. 55): the book sanctions a copyright header on every file;
  [The File](./jsdoc/applications/file.md) gives a file no block by default. This repository does
  not distribute licensed source, so the case the header exists for does not arise.
- **Informative comments** (p. 56): the book allows a comment stating what a regular expression
  matches, while conceding the code would be clearer moved into a named declaration;
  [Values](./jsdoc/extraction/values.md) requires exactly that move.
- **Clarification comments** (p. 57): the book allows `// a < b` beside an opaque assertion;
  [Extraction](./jsdoc/extraction/index.md) admits a comment in a test only to give a case its
  context, never to gloss an assertion, whose meaning is carried by the test title or a named
  declaration.
- **Amplification** (p. 59): the book allows a comment insisting that a trivial-looking call
  matters. The content is a genuine why and is adopted, but its placement is not. The extraction
  gate moves it onto a named declaration rather than leaving it above the expression.
- **Explanatory variables without limit** (G19, p. 296): the book holds that more explanatory
  variables are generally better than fewer. Naming a fact the expression does not carry is held,
  and held enthusiastically; the "without limit" half is declined by
  [Variable Economy](../../variable-economy.md), which bans the alias, the rename and the result
  named only to be returned on the next line.
