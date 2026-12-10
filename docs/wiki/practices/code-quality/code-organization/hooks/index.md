# Hooks

This module governs how hooks are arranged in files and folders: what one file exports, and when a
hooks folder carries an index.

## Sections

1. [Hook Barrels](./hook-barrels.md): A hooks folder carries an index only where its hooks need
   exposing outside it and what it exports is light; a hook with a heavy dependency stays out and is
   imported by its concrete path
2. [Hook Files](./hook-files.md): A file exports at most one hook; hooks that are related and cannot
   be consolidated are grouped in a folder, one file each

## Content

The two rules are one subject split by construct: a hook's own file, and the barrel over several of
them. They are apart because a hook declaration is something a pattern can find, and a heavy import
behind a barrel is not.

### What Belongs Here

This module decides what a hook file exports, how related hooks are grouped, whether a hooks folder
carries an index, and which path a consumer imports a hook by.

### What Does Not

Two neighboring subjects have pages of their own:

- **What a hook file is named**: [File Names](../file-names.md)
- **Where a module's hooks sit**: [Modularization](../modularization.md)
