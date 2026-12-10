<!-- Generated from .rule-library/monorepo/structure/packages/tooling/contract.md by `yarn rules:build` — edit the library file, never this one. Rule body: eb928965b4f1 -->

# Tooling Packages

A **tooling package** holds configuration and support consumed while developing and never shipped
(lint configuration, TypeScript configuration, the modules an agent session reads). It is a package,
so it never stands alone, and `docs/wiki/practices/monorepo/structure/packages/index.md` carries
what being a package settles.

What a tooling package changes about the shape every workspace carries:

- **A tooling package declares `@tooling/tsconfig/tsconfig.tooling.json` where it has TypeScript to check.**
- **A tooling package roots at `src/`, with `tests/` beside it.**
- **A tooling package declares one `exports` key per public entry, targeting a file under `./src/`, never a wildcard.**
- **A tooling package keeps each command in an entry folder, run through a `bin` entry or the workspace script.**
- **A tooling package declares `workspace.dependents`, the tooling packages allowed to depend on it.**
- **A tooling package has no deployment.**

## The Product Is Committed, Not Built
- **A tooling package is always just-in-time and declares nothing that emits.**
- **A tooling package declares the formatting scripts, the lint surface, and `test` and `test:cov` like every workspace**, `@tooling/tsconfig` excepted since it ships no TypeScript.
- **A tooling package roots at `src/` whether or not anything compiles it**, per `docs/wiki/practices/monorepo/structure/layout.md`.
- **A tooling package's `exports` keys never name `src`; only the target does.**

## A Command Is an Entry Folder, and Is Run Through Yarn
- **A command a tooling package runs (a validator, a generator, a CLI wrapper) is an entry folder, `<name>/exec.mts`**, under the `scripts/` folder of its module, or the `validation/` folder where it checks the repository, per `docs/wiki/practices/monorepo/structure/packages/tooling/modules.md`.
- **Nothing outside the package runs a command by its path**, apart from the four callers in the last table of this section.
- **A file that a command and other code both need stays out of the entry folder**, at its module's root, and is imported by the package's name.
- **A command is reached by the route its caller selects.**
- **A single workspace running a tooling command takes no dependency on the package for it.**
- **Only the four callers in the table below run a command by its path from the repository root**, because Yarn is out of their reach, and no other caller does.

## One Package Holds Every Table
- **Every registry and table of `@tooling/agents`, `@tooling/docs`, `@tooling/github` and `@tooling/monorepo` lives in `@tooling/monorepo`'s `src/config/`**, one file per subject, whichever workspace reads it, per `docs/wiki/practices/monorepo/structure/packages/tooling/modules.md`.
- **The other tooling packages declare their own tables beside the code that reads them.**

## A Product Workspace Takes It as a devDependency
- **A product workspace declares a tooling package in `devDependencies`** and imports it from a config file, a script or a test, never from a module under its sources root.
- **A runtime import of a tooling package is the signal that the module in question is not tooling.**
- **A tooling package's own third-party libraries are `dependencies` of that package** (`zod` and `js-yaml` in `@tooling/monorepo`), because its code imports them when a tool runs, and they follow `docs/wiki/practices/monorepo/dependencies/single-version-policy.md`.

## A Tooling Package Lists Its Dependents
- **A tooling package lists the tooling packages allowed to depend on it as `workspace.dependents`**, `[]` where none may.
- **Between tooling packages the manifest follows the code.**

## A Tooling Package May Ship No TypeScript at All
- **`@tooling/tsconfig` publishes JSON configs and nothing else, so it declares no `tsconfig.json` of its own and no `type` field.**
- **Its configs sit in `src/` and its manifest exports each under the name a consumer extends**, so a consumer's `extends` never names the directory.

Full rule: .rule-library/monorepo/structure/packages/tooling/contract.md
