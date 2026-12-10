# Code Organization

This module holds the conventions that decide where code sits and how its pieces find one another:
what a file is called, what a module folder holds, and how code inside one module imports code in
the same module.

## Sections

1. [Barrels](./barrels.md): An `index.ts` barrel is how a module states its public API, and it still
   exists whichever path a consumer imports; a spec imports the module under test through it
2. [Browser Bundle Imports](./browser-bundle-imports.md): An app's browser-bound code imports the
   concrete path rather than a barrel, a hooks barrel apart, while a package's own modules may
   import the package's barrel
3. [Component Files and Folders](./component-files.md): Every .tsx file is a component file
   exporting one component and only types beside it, a set rendered per member is a component and
   never an exported record of components; no folder stands in for a component, and a folder of
   components is a group with no index file unless a UI package exports it or it is a submodule of a
   group a UI package exports; a UI package may split a bucket too large for one exports entry into
   submodules each exported on its own
4. [File Names](./file-names.md): Every folder and file is hyphen-case except a component file,
   which is PascalCase, and a name a framework, a tool or the shadcn CLI fixes; a file does not
   repeat its folder's name
5. [Hooks](./hooks/index.md): A file exports at most one hook, and a hooks folder carries an index
   only over what is light
6. [Modularization](./modularization.md): A module is a hyphen-case folder treated as one unit,
   recognized by position or by its siblings where no index marks it, named for what it holds as
   read from the module around it, with a fixed set of member files, a narrow surface and one
   `tests/` folder at the outermost module
7. [Module Depth](./module-depth.md): Whenever a module is created, reshaped or drawn, in any
   language, the codebase-design skill is read and its four tests applied: the deletion test, a
   small interface, a seam only where two adapters vary, and dependencies passed in
8. [A Module Names Only Its Own Subject](./subject-vocabulary.md): A module's types, members, props,
   identifiers, file names, copy and doc comments come from its own subject, never from a
   consumer's, and the consumer maps its terms onto the module's where it calls it
9. [Name Specificity](./name-specificity.md): An exposed name carries the subject an importer needs,
   in every language
10. [Relative Imports](./relative-imports.md): A module never aliases into itself; an import of
    something in the same feature is relative, and `~/` marks a consumer crossing in
11. [Submodule Exports](./submodule-exports.md): An index re-exports a submodule through the
    submodule's own index, as a wildcard where the two expose the same names and as a named subset
    where they do not, and never reaches past an existing index into the submodule's files

## Structure

Child modules at this level are `[convention]/`, one per convention split into several rules by
construct. A convention that takes one rule stays a page here rather than becoming a module.

## Content

The rules in this module answer the question a reader asks before reading a line of a file: where
the thing they want is, and what its name says about it. They are grouped because they share that
subject (the arrangement of code into files and folders) rather than because they share a mechanism.

### What Belongs Here

This module decides how files and folders are named, what a component file and its folder hold, what
a module folder holds, how specific the names a module exposes are, whose vocabulary those names are
drawn from, and how the import paths between modules are written.

### What Does Not

Three neighboring subjects have pages of their own:

| Not this                                   | It goes here instead                                                        |
| ------------------------------------------ | --------------------------------------------------------------------------- |
| How a string is quoted or a binding named  | [style/](../style/index.md)                                                 |
| Where a workspace's sources and configs go | [Workspace Contents](../../monorepo/structure/layout.md)                    |
| Which workspace may depend on which        | [Dependency Direction](../../monorepo/dependencies/dependency-direction.md) |
