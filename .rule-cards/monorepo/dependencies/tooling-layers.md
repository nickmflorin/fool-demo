<!-- Generated from .rule-library/monorepo/dependencies/tooling-layers.md by `yarn rules:build` — edit the library file, never this one. Rule body: c5751adffc8e -->

# Tooling Layers

Every tooling package lists, as `workspace.dependents` in its manifest, the tooling packages allowed
to depend on it, `[]` where none may. `docs/wiki/practices/monorepo/dependencies/dependents.md`
states what the list enforces for any workspace, and every package sub-type requires it. A tooling
package's code imports another only where that package lists it, and its manifest declares one only
on the same terms.

The layers are derived from the lists, as `docs/wiki/practices/monorepo/dependencies/dependents.md`
defines them. Never restate the graph or a package's layer:
`docs/wiki/reference/architecture/tooling-layers.md` draws both. `yarn docs:layers` generates that
page and `yarn docs:layers:check` holds it to the manifests, so a manifest that changes its list
regenerates the page in the same change.

A code import is declared in `dependencies`, and a toolchain package that only a config file or a
bin uses is declared in `devDependencies`, the one block where the constraint admits a toolchain
package that does not list the declarer.

## The Toolchain Is Exempt in Config Files and Scripts
- **Every tooling package's config files and scripts may import the toolchain, whatever the toolchain package lists.**
- **A tooling package's tests and other modules import the toolchain only where the toolchain package lists that tooling package.**
- **The part of `@tooling/eslint` a config file loads imports no workspace but `@tooling/monorepo/workspaces/dependents`, `@tooling/monorepo/config/scopes` and `@tooling/monorepo/model/feature-graph/order`, and none of the three imports anything outside itself.**

## A Product Workspace Takes Tooling Only Where a Tool Reads It
- **A product workspace imports tooling from its config files, its scripts and its tests, and never from its sources.**
- **A product workspace's config files import the toolchain, its scripts and tests import `@tooling/testing`, and its sources import no tooling package.**
- **A product workspace's manifest declares tooling only as `devDependencies`, and only the toolchain and `@tooling/testing`, as `docs/wiki/practices/monorepo/dependencies/dependency-direction.md` states.**
- **A script's helpers come from `@larder/node-lib`.**

## Nothing in Tooling Depends on the Product but `@larder/node-lib`
- **A tooling package imports no product workspace, `@larder/lib` included, and declares none in its manifest, except `@larder/node-lib`, which `ToolingProductPackages` in `tooling/eslint/src/constants.mjs` lists.**
- **A helper both sides need belongs in `@larder/node-lib` where it runs on Node alone and imports no workspace, and in a tooling package otherwise.**

## The Root Imports Only the Toolchain, and Only From Its Config Files
- **A root file imports a workspace only where it is a config file a root tool looks for (the file kinds above, measured from the repository root) and only from `RootConfigPackages` in `tooling/eslint/src/constants.mjs`: the toolchain, `@tooling/github` for `commitlint.config.mjs`, and `@tooling/monorepo` for `yarn.config.cjs`.**
- **Every other root file imports no workspace, so code that needs one moves into it.**
- **The root manifest declares only `RootConfigPackages` as `workspace:*` dependencies, since a workspace declared there is one nothing at the root may import; `yarn constraints` fails any other.**
- **A root script that runs another workspace's script through `yarn workspace <name> …` declares nothing for it.**

### A Root Config Takes Types From a Public Type Surface
- **A root config file may also take types, by `import type` or `export type` alone, from a module under a prefix in `RootConfigTypeSurfaces`, declared in `tooling/monorepo/src/config/scopes.mts` and re-exported from `tooling/eslint/src/constants.mjs`.**
- **The root manifest declares nothing for the type surface.**

## No Workspace Imports From `.claude/` or `.github/`
- **Nothing imports a file under `.claude/` or `.github/` apart from the root workspace's own `.claude/` files, from one another.**
- **A relative path that leaves a tooling package, or enters one, is an error too, because a workspace reaches another by its package name.**
- **The one exception is a file read before an install: it reaches a file of another tooling package that imports only Node's built-ins by relative path, and only along an edge `BootstrapEdges` in `tooling/eslint/src/plugins/larder/rules/import-boundaries/` names.**

## Every `git` and `gh` Call Runs Through `@tooling/github`
- **Tooling packages, and the hooks and skills they hold, run `git` and `gh` through `@tooling/github`, never through a runner of their own.**
- **Inside `@tooling/github`, every `git` command is a method of `GitClient` and every `gh` call a method of `GitHubClient`, both in `tooling/github/src/client/`, apart from the `git` commands of the modules that run git directly.**
- **A module of the tooling packages runs git directly only where it cannot use `GitClient`, as in these cases:**

Full rule: .rule-library/monorepo/dependencies/tooling-layers.md
