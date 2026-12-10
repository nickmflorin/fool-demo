<!-- Rule-sync: 55012b57dd94 -->

# Barrels

This page argues what an `index.ts` barrel is and why it stays a module's declared API whichever
path a consumer imports. Which import path a module writes where a barrel exists is
[Browser Bundle Imports](./browser-bundle-imports.md), and what a folder or file is named is
[File Names](./file-names.md).

## Content

A barrel is an `index.ts` that re-exports what a module chooses to expose. Declaring one is how a
module states its public API: a reader who wants to know what a folder offers opens its index rather
than every file beside it, and a reviewer sees the module's surface change in one place.

Importing _through_ a barrel is a different question, and the answer depends on whether the
importing module reaches the browser, which [Browser Bundle Imports](./browser-bundle-imports.md)
argues. The two questions stay apart because answering the second never withdraws the first: a rule
that banned the import path and was read as a ban on the file would leave a module with no declared
surface.

### What Belongs Here

This page sets what a barrel declares and that it still exists where consumers import a concrete
path.

### What Does Not

Neighboring subjects have pages of their own:

| Not this                                                     | It goes here instead                                  |
| ------------------------------------------------------------ | ----------------------------------------------------- |
| Which path a module writes to import something with a barrel | [Browser Bundle Imports](./browser-bundle-imports.md) |
| Which folders in a tree of components may declare a barrel   | [Component Files and Folders](./component-files.md)   |
| Whether a hooks folder declares a barrel                     | [Hook Barrels](./hooks/hook-barrels.md)               |
| How a barrel re-exports a submodule's index                  | [Submodule Exports](./submodule-exports.md)           |

## A Barrel Declares a Module's API

Which folders may declare an `index.ts` inside a tree of components is a separate question, answered
in [Component Files and Folders](./component-files.md), and whether a hooks folder declares one is
answered in [Hook Barrels](./hooks/hook-barrels.md).

The barrel still exists and is still the module's declared API. The concrete-path requirement
governs the import path a consumer writes, not whether the `index.ts` is created: the barrel is what
a package's own modules and a server-only module import through, and what a package's `exports` map
points at, so removing it to satisfy the concrete-path requirement would break the consumers that
are allowed to use it.

## Applying the Convention

A spec reaches no bundle, so it imports the module under test through the barrel like any outside
consumer. Importing through the barrel is what makes a spec exercise the surface the module
declares, so a symbol dropped from the barrel fails the spec that depended on it rather than passing
through a path no consumer has.

## Related

- [Browser Bundle Imports](./browser-bundle-imports.md): which path a browser-bound module imports
- [File Names](./file-names.md): how the folder and file holding a barrel are named
- [Barrel Imports](../react/performance/barrel-imports.md): the bundle-size reasoning in full
