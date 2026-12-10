<!-- Generated from .rule-library/monorepo/structure/folder-groups.md by `yarn rules:build` — edit the library file, never this one. Rule body: 69fa10fe04a5 -->

# Folder Groups

Every workspace's sub-type names one directory at the repository root (`apps/`, `services/`,
`clis/`, `packages/`, `ui/` or `tooling/`), and the workspace sits directly inside it.
`docs/wiki/reference/monorepo/structure/layout.md` draws the groups as a tree.

Which sub-type names which group is `docs/wiki/practices/monorepo/structure/taxonomy.md`, and
`tooling/monorepo/src/config/monorepo.mts` declares the pairing once for every consumer.
`yarn constraints` holds each workspace's target path to its sub-type's group, and
`yarn workspaces:check` holds it to the depth below. A group's scope is a package-name scope like
any other, so a new group adds it to `InternalScopes` in `tooling/monorepo/src/config/scopes.mts`,
per `docs/wiki/practices/monorepo/guardrails/eslint.md`.

## A Group Holds Its Workspaces One Layer Deep
- **A target path is the group and the workspace's own directory, with nothing between them.**
- **An app's directory carries the whole name**, so the directory and the workspace's name read the same.
- **A manifest any deeper is never a workspace's.**
- **A group's glob is never written down twice.**

## A Workspace Is a Declared Directory Carrying a Manifest
- **A workspace is one install, resolved by the root `yarn.lock`.**
- **A workspace is resolvable by name.**
- **A workspace is reachable by script.**
- **A directory with no manifest is not a workspace**, whatever it holds and wherever it sits.
- **A manifest in a directory no entry names is not a workspace either.**
- **A workspace is never nested inside another**, because hoisting rather than its own declaration would decide which copy of a dependency the inner one takes.

## Deliberate Exceptions
- **`@larder/lib` lives at `packages/library`.**
- **`@larder/node-lib` lives at `packages/node-library`**, mirroring `@larder/lib`.

Full rule: .rule-library/monorepo/structure/folder-groups.md
