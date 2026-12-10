---
applyTo: '**/*.tsx'
description:
  "An app's client code and a package's consumers import concrete module paths, never a barrel"
---

<!-- Generated from .rule-library/code-quality/react/performance/barrel-imports.md by `yarn rules:build` — edit the library file, never this one -->

# Import Concrete Modules in App Code and From Packages

An app's client code, and any consumer of a package, imports concrete module paths, never a barrel.

- **A package's own modules may import the package's barrel.**
- **An app's client code may import a hooks barrel** under
  `docs/wiki/practices/code-quality/code-organization/hooks/hook-barrels.md`.
- Which files the ban reaches is
  `docs/wiki/practices/code-quality/code-organization/browser-bundle-imports.md`.
- The linter catches barrel imports only in part. The shared `no-restricted-imports` pattern in
  `tooling/eslint/src/support/rules/restricted-imports.mjs` reports a specifier ending in `/index`,
  with or without a `.ts`, `.tsx`, `.js` or `.jsx` extension. It misses a package's root barrel
  (`@ui/base`) and a directory imported by its own path, whose `index` file resolves implicitly. A
  passing lint run is therefore no evidence that a file imports no barrel.
