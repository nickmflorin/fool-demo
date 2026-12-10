<!-- Generated from .rule-library/monorepo/structure/manifests.md by `yarn rules:build` — edit the library file, never this one. Rule body: 7ab50be26aed -->

# Workspace Manifest Fields

This rule governs what a workspace's `package.json` declares. The scripts it declares are
`docs/wiki/practices/monorepo/structure/scripts.md`, its classification is
`docs/wiki/practices/monorepo/structure/taxonomy.md`, and which versions its dependencies carry is
`docs/wiki/practices/monorepo/dependencies/single-version-policy.md`.

## Every Workspace Declares These Six
- **Every workspace manifest declares `name`, `description`, `private`, `workspace`, `scripts` and `devDependencies`.**
- **`private` is `true`, always.**
- **`devDependencies` holds at minimum `@tooling/tsconfig`, `@tooling/eslint` and `@tooling/prettier`, apart from any its code imports.**
- **A tooling package whose code imports one of the three declares that one in `dependencies` instead**, per `docs/wiki/practices/monorepo/dependencies/tooling-layers.md`.

## A Field That Describes Publishing Is Left Out
- **A new workspace declares none of `version`, `license`, `files`, `module`, `repository` and `publishConfig`.**
- **The one exception is a workspace whose packager reads `version`**, which _A Packager That Reads a Field Is the Reason to Keep It_ covers.

## Where the Workspaces Diverge, and Why Not to Normalize Them
- **A workspace declares each of the four to match its own kind, never the majority.**
- **`exports` points at sources or at `dist/`, depending on who compiles.**
- **`type` is `module`, `commonjs`, or absent.**
- **`engines` belongs to a workspace with a runtime of its own**, a deployed or run app.
- **`sideEffects` belongs to a source-delivered package whose modules have them.**

## A Packager That Reads a Field Is the Reason to Keep It
- **A tool that reads a field earns it, and a tool that defaults to what the field would have said does not.**
- **Read the packager before adding a field for it.**

Full rule: .rule-library/monorepo/structure/manifests.md
