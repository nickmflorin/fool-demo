<!-- Rule-sync: 99563894acd6 -->

# Barrel Imports

An app's client code and a package's consumers import concrete module paths, never a barrel.

## Content

Bundle size is latency: it costs the user seconds before anything appears, it compounds, and no
amount of later optimization recovers it. A barrel import pulls every module the barrel re-exports
into the client's module graph, so an app's client code and any consumer of a package import
concrete module paths instead.

A module inside a package may import its own package's barrel. An app's client code may import a
hooks barrel under [Hook Barrels](../../code-organization/hooks/hook-barrels.md), which holds only
what is light. Which files the ban reaches, and which are exempt, is
[Browser Bundle Imports](../../code-organization/browser-bundle-imports.md), which owns the ban:
declaring a barrel is correct, importing through one is what costs.

### What Belongs Here

This page sets why a barrel import costs bundle size and how far the linter's check for it reaches.

### What Does Not

One neighboring subject has a page of its own:

- **Which files the barrel-import ban reaches**:
  [Browser Bundle Imports](../../code-organization/browser-bundle-imports.md)

## What the Linter Catches

The linter enforces part of this rule, never all of it. The shared `no-restricted-imports` pattern
in `tooling/eslint/src/support/rules/restricted-imports.mjs` reports a specifier ending in `/index`,
with or without a `.ts`, `.tsx`, `.js` or `.jsx` extension. It misses a package's root barrel
(`@ui/base`) and a directory imported by its own path, whose `index` file resolves implicitly, so a
passing lint run is no evidence that a file imports no barrel.
