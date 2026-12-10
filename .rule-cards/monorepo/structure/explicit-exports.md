<!-- Generated from .rule-library/monorepo/structure/explicit-exports.md by `yarn rules:build` — edit the library file, never this one. Rule body: dda5a2623a3f -->

# Explicit Exports

A package's `exports` map lists its public entries one by one:

`yarn workspaces:check` fails a workspace whose `exports` map carries a key or a target with a
wildcard.

- **Each key names one public entry**, and its target is one file: the `index` barrel of a folder, or a single module.
- **No key and no target carries a `*`**: not the root `"./*"`, and not a folder pattern such as `"./hooks/*"`.
- **A submodule is reached one of two ways**: its parent's barrel re-exports it, or it takes a key of its own pointing at its own barrel.
- **A key never names `src`**, per `docs/wiki/practices/monorepo/structure/packages/contract.md` and the tooling contract beside it.

Full rule: .rule-library/monorepo/structure/explicit-exports.md
