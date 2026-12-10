# Style

This module holds the code-style conventions: the surface-level rules that govern how code looks
rather than what it does.

## Sections

1. [Commenting](./commenting/index.md): Comments in every file type and the JSDoc a node file
   attaches to a declaration, the two forms of non-code writing, and the line between them
2. [Destructuring](./destructuring/index.md): A member of a call's result is read by destructuring
   the call, and a destructured property keeps its name unless a name collision forces another
3. [Enum Aliases](./enum-aliases.md): A module-scope constant that only renames one enum member is
   never declared, and the member is written where it is used
4. [Function Declarations](./function-declarations.md): Every function is a `const` bound to an
   arrow; `function` is reserved for overload sets and generators
5. [Lookup Misses](./lookup-misses.md): A missed id lookup in a cross-reference throws or logs the
   dropped ids, never a silent shrink
6. [Set Naming](./set-naming.md): A set read by member is singular and its type shares its name, a
   list or a record keyed by the set is plural, and a model and its derived types are named from the
   set
7. [Source Text](./source-text.md): The layout of the text itself where no formatter decides it; a
   `return` is never preceded by a blank line, at any body length
8. [Strings](./strings.md): Single quotes, template literals for interpolation, and a long literal
   split with `+` rather than left to overrun
9. [Variable Naming](./variable-naming.md): Module-scope constants are PascalCase or
   `CAPITALIZED_SNAKE_CASE`; a `const` bound to a function is a function, and a binding inside a
   function or a block is camelCase apart from listed exceptions

## Structure

Child modules at this level are `[convention]/`, one per style convention whose mechanics take more
than a single page to state. A further case of a convention already here is a page inside its
module, and a convention that fits on one page stays a page at this level rather than becoming a
module for symmetry.

## Content

The style conventions are the rules a reader notices before reading a single expression: what a
binding is called, how a string is quoted, whether a comment is there at all. They are grouped
because they share a property (each is checkable by eye, and most are checkable by a tool) rather
than because they share a subject.

### What Belongs Here

This module sets the rules about commenting, destructuring, strings, naming and formatting. It
decides what a binding is called and which syntactic form declares a function, since both are
decided by eye rather than by the type system, and it decides what a missed lookup in a
cross-reference does.

### What Does Not

Five neighboring subjects have modules or pages of their own:

| Not this                                  | It goes here instead                                |
| ----------------------------------------- | --------------------------------------------------- |
| What a file or module is called and holds | [code-organization/](../code-organization/index.md) |
| A machine check, and how one is withdrawn | [guardrails/](../guardrails/index.md)               |
| How much a reader must hold in their head | [Readability](../readability.md)                    |
| How a Markdown page is shaped             | [documentation/](../../documentation/index.md)      |
| What a binding's **type** says about it   | [typescript/](../typescript/index.md)               |
