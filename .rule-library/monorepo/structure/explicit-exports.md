---
description:
  'Every key in a package exports map names one public entry and targets one file, a folder index
  barrel or a single module, and no key or target carries a wildcard'
paths:
  - '**/package.json'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.boundaries']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/explicit-exports.md -->

# Explicit Exports

A package's `exports` map lists its public entries one by one:

- **Each key names one public entry**, and its target is one file: the `index` barrel of a folder,
  or a single module. A compiled package's conditions (`import`, `require`, `types`, `default`) each
  target one file the same way.
- **No key and no target carries a `*`**: not the root `"./*"`, and not a folder pattern such as
  `"./hooks/*"`.
- **A submodule is reached one of two ways**: its parent's barrel re-exports it, or it takes a key
  of its own pointing at its own barrel.
- **A key never names `src`**, per `docs/wiki/practices/monorepo/structure/packages/contract.md` and
  the tooling contract beside it.

```json
// Disallowed: every file under src/ is public, so the map hides nothing and each internal file
// becomes something a consumer can import.
{
  "exports": {
    "./*": "./src/*.mts"
  }
}

// Correct: each key is a folder's barrel or a single module, and a file the map does not name stays
// internal.
{
  "exports": {
    "./agents": "./src/agents/index.mts",
    "./agents/rules": "./src/agents/rules/index.mts",
    "./constants": "./src/constants.mts"
  }
}
```

```json
// Disallowed: a folder pattern publishes every hook, including one written as an internal helper.
{
  "exports": {
    "./hooks/*": "./src/hooks/*.ts"
  }
}

// Correct: the folder's barrel decides which hooks are public.
{
  "exports": {
    "./hooks": "./src/hooks/index.ts"
  }
}
```

`yarn workspaces:check` fails a workspace whose `exports` map carries a key or a target with a
wildcard.
