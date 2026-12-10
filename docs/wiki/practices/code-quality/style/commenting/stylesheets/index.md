# Stylesheets

<!-- illustrative-paths: docs/assets -->

This module governs code documentation in CSS, SCSS and Sass: which positions take a doc and which
take a comment, what each may say, and the delimiter that tells them apart. A stylesheet doc is the
counterpart of a JSDoc block, held to the same bar and written in the terms a stylesheet has.

## Sections

1. [Extraction](./extraction.md): The gate in stylesheet terms, applied to a custom property, a Sass
   variable, a class or a mixin, and to the explanation that stays a comment
2. [Applications](./applications.md): The taxonomy of every place a doc or a comment attaches, and
   for each leaf its register, its two thresholds, its opening and its tags
3. [What a Stylesheet Doc Says](./content.md): What a nameless declaration's doc may say, the opaque
   value whose effect is a what, and the sources a why comes from
4. [Format](./format.md): The doc and the comment shape in CSS, the forms in SCSS and Sass, the
   SassDoc tags and the wrap

## Content

A stylesheet has what a node file has (a doc and a comment, and a delimiter that tells them apart)
and it lacks two things a node file has. Nothing names most of its declarations, and nothing reads
its docs: no editor surfaces one on hover and no linter holds one to a shape. The missing names
raise how often a doc earns a sentence; the missing readers mean the shape is a convention the
writer keeps.

### What Belongs Here

This module decides everything about a doc or a comment in a first-party `.css`, `.scss` or `.sass`
file: whether one belongs at a position, which of the two it is, what it may say, and how it is
written.

### What Does Not

Four neighboring subjects have pages of their own:

- **The contract every comment answers to**: [Comments and Deferred Work](../comments.md), which
  holds a comment to why and never what, to nothing that goes stale, and to no banners
- **The terminology dividing a doc from a comment**: [Commenting](../index.md)
- **The argued definitions of the what, the why and the how, which this module cites rather than
  restates**: [What a Block Says](../jsdoc/content.md)
- **Whether a class list in markup is extracted**: [Class Lists](../jsdoc/extraction/class-lists.md)

The stylesheets under `docs/assets/` fall outside the module altogether, because they are generated
or vendored design-system output rather than sources.

## Four Questions, in the Order They Arise

The pages divide on the four questions [JSDoc](../jsdoc/index.md) asks of a block, and they come up
in the same order:

| The question                                          | Answered by                                |
| ----------------------------------------------------- | ------------------------------------------ |
| Should this be a custom property or a mixin?          | [Extraction](./extraction.md)              |
| Does this position take a doc, a comment, or nothing? | [Applications](./applications.md)          |
| What may the doc or the comment say?                  | [What a Stylesheet Doc Says](./content.md) |
| What does it look like?                               | [Format](./format.md)                      |

Extraction comes first because a value that should have been a custom property is not a
documentation question at all, and applications comes second because the position decides whether
the text is a doc or a comment before a word of it is written.

## The What Moves, and the How Never Does

One thing differs from the JSDoc module, and it is the reason this module exists rather than a
paragraph in that one. [Applications](../jsdoc/applications/index.md) in the JSDoc module files
every kind of declaration as a leaf of a taxonomy and gives each leaf a what threshold: the
condition under which a sentence saying what the declaration is may stand alone. A TypeScript
declaration has a name that usually carries its what, so a file, a module-local constant and a
component all sit at `why-bound`, where a what is written only to open a block a why has already
earned, and a doc that is only a what is rare.

A stylesheet declaration usually has no such name: a selector says where its declarations apply, and
`:root` says it about every token in the file. So most stylesheet leaves sit at `name-gap`, where a
what may stand alone because the name leaves the meaning open, and a doc that is only a what (one
sentence saying which group an anonymous block holds) is the common, correct case.

The floor under every threshold stays where it is: a doc that restates its selector or its
declarations is deleted, and [What a Stylesheet Doc Says](./content.md) shows the line. The ban on
the how stays as well: a doc never narrates what its declarations do, and the arithmetic inside a
colour function or a `calc()` is the how, however opaque, while the visible effect of that
arithmetic is a what.

## Where the Rules Attach

The module's library rules carry one glob per extension for every folder group a workspace sits in,
so they reach every stylesheet any workspace holds, a group with no workspace in it yet included.
What they leave out is `docs/`, whose stylesheets under `docs/assets/` are generated or vendored
design-system output that nobody edits by hand. The exclusion has to be made by naming what is
included, because neither Claude Code's `paths` nor Copilot's `applyTo` subtracts a pattern, and the
globs are written out rather than braced because the Copilot mirror joins them with commas.

## Nothing Enforces the Module's Rules

Nothing enforces any rule in this module. `**/*.css` is listed in
`tooling/eslint/src/configs/base/ignores.mjs`, no stylesheet linter is configured, and no SassDoc
tooling is installed, so every rule in the module binds as a convention and review is its only
checker.
