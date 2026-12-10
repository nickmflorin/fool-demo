<!-- Rule-sync: a7723a9f7da2 -->

# Workspace Script Requirements

<!-- illustrative-names: @larder/scheduling -->

Every `package.json` in the repository declares the same formatting scripts, defined the same way,
whether or not the package is a yarn workspace. Every yarn workspace declares the same lint surface
on top of them, and answers the test tiers below under their names.

## Content

The requirement exists because both surfaces are repository-wide while the commands that carry them
are per-package. A workspace that names its scripts differently, or points `--ignore-path` at a
local file, silently removes itself from the repository's formatting guarantee. Nothing fails, which
is exactly why it has to be written down. The lint surface fails the same way: the root ESLint
scripts are fan-outs that run `yarn workspaces foreach … run <name>` in every workspace, auth and
e2e included, and the fan-out skips a workspace that does not declare the script, so a workspace
missing `eslint:changed` is left out of `yarn eslint:changed` while the run reports success.

The glossary of every script, what each costs, and why Prettier runs once while ESLint runs per
workspace is at [Workspace Scripts](../../../reference/monorepo/structure/scripts.md). This page
states only what a package must declare.

### What Belongs Here

This page sets the formatting scripts every `package.json` declares and the lint surface every yarn
workspace declares, with their exact definitions and the scope each name promises, and it names the
three test tiers and what each one promises.

### What Does Not

Two neighboring subjects have pages of their own:

- **What the root scripts do, how the flattened Prettier pass is structured, and what each pass
  costs**: [Workspace Scripts](../../../reference/monorepo/structure/scripts.md), the reference
  glossary
- **How the runner behind the test tiers is configured**:
  [Workspace Test Configuration](./testing.md)

## A Name Promises Its Scope

Two scopes run through both surfaces, and a script's name says which one it covers. A name ending in
`:changed` covers the files the branch changed, against the branch its pull request targets or
`origin/main` where none answers, plus the working tree. The same name without the suffix covers the
whole package, which is what a reader expects of `prettier` or `eslint` run in a directory: for
Prettier that is every file git would carry under it and every local file beneath it, and for ESLint
every file under it, whatever git makes of it. Giving the narrow run a name of its own is what
leaves the bare name free to mean the whole package, so a full run never has to be spelled as an
exception.

Neither scope fails on a local file. A local file is on no branch, so nothing in it can fail a pull
request: a full-scope run prints its findings under a heading of their own and leaves them out of
the exit status, and a `:changed` run never lists one, because git's list of untracked files leaves
out every file git ignores. A fresh CI checkout holds no local file, so the full run on a
developer's machine fails where CI would and nowhere else.

## The Formatting Scripts

Every `package.json` declares these scripts, each defined exactly as the table gives it:

| Script                           | Definition                                   | Purpose                                        |
| -------------------------------- | -------------------------------------------- | ---------------------------------------------- |
| `prettier`                       | `prettier-all`                               | Fails if a file in this package is unformatted |
| `prettier:cached`                | `prettier-all --cache`                       | Repeat runs re-check only what changed         |
| `prettier:cached:changed`        | `prettier-changed --cache`                   | The changed files, with the same cache         |
| `prettier:changed`               | `prettier-changed`                           | The same, over the branch's changed files      |
| `prettier:format`                | `prettier-all --write`                       | Reformats every file in this package in place  |
| `prettier:format:cached`         | `prettier-all --write --cache`               | The same rewrite, with the same cache          |
| `prettier:format:cached:changed` | `prettier-changed --write --cache`           | The changed-file rewrite, with the same cache  |
| `prettier:format:changed`        | `prettier-changed --write`                   | Reformats the branch's changed files in place  |
| `format`                         | `yarn prettier:format && yarn eslint:format` | The package's stable formatting entry point    |

Each definition is one string in every workspace manifest but one, because `prettier-all` and
`prettier-changed` are `bin` entries of `@tooling/prettier`, resolved the same way wherever it is
declared rather than relying on what is hoisted where it runs. `@tooling/prettier`'s own Prettier
scripts run the bins' files by path (`node src/scripts/prettier-all.mts`), because Yarn links no
workspace as its own dependency, and a package outside the workspace toolchain reaches the bins by
path, for the reason
[Packages Outside the Workspace Toolchain](#packages-outside-the-workspace-toolchain) gives. The
bins carry the parts a raw Prettier command would have to spell out per workspace: both root ignore
files, resolved from the repository root so a root-anchored entry matches from any depth, and
`--ignore-unknown`, so a `.png` or a `.env` is skipped rather than a hard error.
[Prettier](../guardrails/prettier.md) argues what each scope covers.

```json
// Correct, in a workspace's package.json: the bin carries both root ignore files and
// `--ignore-unknown`, so the definition is one string wherever the workspace sits.
{ "scripts": { "prettier": "prettier-all" } }
```

```json
// Disallowed, the same package.json: a raw Prettier command pointing at a local ignore file, so the
// root ignore files never apply and the workspace drops out of the repository's guarantee.
{ "scripts": { "prettier": "prettier . --check --ignore-path .prettierignore" } }
```

`format` is a separate name from `prettier:format` because it is the stable entry point: it composes
the formatting passes, so a pass such as `eslint:format` joins or leaves the chain without any
caller moving. The composition follows what the package has: a yarn workspace chains
`yarn prettier:format && yarn eslint:format`, while a package outside the lint fan-out declares
`yarn prettier:format` alone.

## The Lint Surface Every Yarn Workspace Declares

Every yarn workspace declares these scripts beside the formatting scripts, each defined exactly as
the table gives it:

| Script                  | Definition                                        | Purpose                                                |
| ----------------------- | ------------------------------------------------- | ------------------------------------------------------ |
| `lint`                  | `yarn eslint && yarn prettier`                    | The full verification: both engines' checks            |
| `lint:errors`           | `yarn eslint:errors && yarn prettier`             | The same, with warn-severity migration noise dropped   |
| `eslint`                | `TIMING=1 eslint-all`                             | The full type-aware lint, with per-rule timing         |
| `eslint:cached`         | `eslint-all --cache`                              | Repeat runs re-lint only what changed                  |
| `eslint:cached:changed` | `eslint-changed --cache`                          | The changed files, with the same cache                 |
| `eslint:changed`        | `eslint-changed`                                  | Only the branch's changed files plus the working tree  |
| `eslint:errors`         | `eslint-all --quiet`                              | Errors only                                            |
| `eslint:errors:changed` | `eslint-changed --quiet`                          | The changed files, errors only                         |
| `eslint:format`         | `eslint-all --fix`                                | The code-file fix pipeline, Prettier's layout included |
| `eslint:format:changed` | `eslint-changed --fix`                            | The same pipeline over the changed files               |
| `eslint:format:fast`    | `eslint-progress` over `eslint.config.format.mjs` | Auto-fixable rules only, no type program; local dev    |

The grid is complete on purpose: every full-scope ESLint script has a `:changed` twin, so the narrow
form of a run is found by adding the suffix rather than by remembering which runs have one.
`eslint:format:fast` is the one without, because it already takes the files it is given. A cached
run stays opt-in rather than the default for the changed set: ESLint keys a cached result on the
file's own content, and a type-aware result also depends on every file the linted one imports, so a
cache replays a stale result after an imported file changes. On a full run that is a fair trade for
speed; on the changed set, the run trusted after an edit, it is not.

Standardization is the argument, in both directions. Downward, the root fan-outs and CI reach these
by name, so a missing or renamed script drops the package out of the repository-wide command without
failing it. Sideways, `yarn workspace <name> eslint:changed` means the same thing in every
workspace, which is what lets the narrow lint paths be recommended generically instead of
per-package.

The definitions are identical character for character, and that is a property worth protecting.
`eslint-all`, `eslint-changed` and `eslint-progress` are `bin` entries of `@tooling/eslint`, which
every workspace declares (as a devDependency, or in `dependencies` where its code imports the
package), the package itself excepted, so no script names a path into `tooling/eslint` and none
varies with the workspace's depth. `eslint-all` and `eslint-changed` take `--cache`, `--fix`,
`--quiet`, `--format <name>` and `--output-file <path>`, and refuse any other argument, so a flag a
caller passes is one the bins honor rather than one they silently drop. A relative path would make
the "same" script a different string two levels down and three levels down, so a copied block would
be wrong in a way nothing reports until the script runs. Declare the surface by copying a sibling
workspace's block unchanged.

```json
// Correct, in a workspace's package.json: the bin resolves the same way at any depth.
{ "scripts": { "eslint:changed": "eslint-changed" } }
```

```json
// Disallowed, the same package.json: a path into tooling/eslint, a different string at every depth,
// so a block copied from a sibling is wrong without anything reporting it.
{ "scripts": { "eslint:changed": "node ../../tooling/eslint/src/scripts/eslint-changed.mts" } }
```

## The Test Tiers Every Yarn Workspace Answers

Three names carry a workspace's suites, and each one means the same tier in every workspace:

| Script             | Declared by                                                                                  | Runs                                                      |
| ------------------ | -------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `test`             | Every workspace, the harness and `@tooling/tsconfig` excepted                                | The unit suite, which reaches nothing past its code       |
| `test:cov`         | Every workspace that declares `test`                                                         | The same suite, with coverage held at the workspace's bar |
| `test:integration` | Only a workspace with a suite whose subject is a running service's or a real tool's behavior | That suite, against the service or tool it exercises      |

The lint surface works because a name means one thing everywhere, and the test scripts need the same
property for a reason that goes past the fan-outs. A task runner that caches results, and a CI gate
that selects a tier, both name the tier once and apply it to every workspace. If `test` reached a
running database in one workspace and nothing outside the process in the next, a cached `test` would
be a result the inputs did not decide: passing on a machine where the database happened to be up,
replayed on one where it is not.

So the line between the tiers is drawn at the code under test, per
[Unit Test Scope](../../testing/unit-test-scope.md). `test` and `test:cov` run unit tests that reach
no network, service, server, real tool or other real process, and do no heavy work such as a real
training run, render or model load. A suite whose subject is a running database's, identity
provider's or other service's own behavior is `test:integration`, which is never cached. A suite
whose subject is a real tool's behavior sits on the same side of the line for the same reason,
whether `yarn install` supplies the tool, as it does ESLint's API, or not, as with
`git-filter-repo`: the machine, its load and its installs decide the result rather than the inputs.
A suite whose subject is a heavy computation's own output sits there too, because the runner's load
decides whether it finishes in time.

The process boundary is not the line, because an in-process server or a compiler loaded as a library
stays inside the process and still carries that cost. Local git against a scratch repository the
test creates stays in `test`, provisionally, while it reaches no remote.

<!-- forward-ref: #1215 — the task cache, with test:integration kept out of it -->

> **Forward reference.** Nothing caches a test run today. A task orchestrator with caching will add
> the cache and keep `test:integration` out of it.

```json
// Correct: the hermetic suite answers `test` and `test:cov` from the default config, and the suite
// that needs a running Postgres answers the tier that names it, from a config of its own.
{
  "scripts": {
    "test": "vitest run",
    "test:cov": "vitest run --coverage",
    "test:integration": "vitest run --config vitest.integration.config.mts"
  }
}
```

```json
// Disallowed: the scripts keep the tiers apart and nothing else does, so a run naming no project
// reaches the integration suite too.
{
  "scripts": {
    "test": "vitest run --project unit",
    "test:cov": "vitest run --project unit --coverage",
    "test:integration": "vitest run --project integration"
  }
}
```

The scripts are not what keeps the tiers apart; the configs are. Vitest's projects look like the
natural home for a second tier, and the scripts can select one with `--project`, but every caller
that does not go through the scripts reads the default config whole: an editor's test runner, a bare
`vitest`, and `vitest related`, which a tool scoping a run to a change reaches for. A project in the
default config is therefore run by all of them, and an integration suite there connects to whatever
database the developer has running and truncates it. A config of its own, named only by
`test:integration`, is a suite nothing reaches by accident.

A workspace with no suite at a tier declares nothing for it, and that is the one case where the
fan-out's habit of skipping an undeclared name is the right behavior rather than the hazard the lint
surface guards against: a workspace with no integration suite has nothing to run, and skipping it
says so. A stub that passes without running anything says the opposite: it reports a suite as run
that does not exist, and a reader of the gate cannot tell the two apart. `test` and `test:cov` are
the other way round, required of every workspace the table names, so `yarn workspaces:check` reports
a workspace missing either.

```json
// Disallowed: a stub, so the fan-out reports an integration suite this workspace does not have.
{ "scripts": { "test:integration": "echo 'no integration suite'" } }
```

Every other test script is the workspace's own, named on its page and promising nothing about a
script of the same name elsewhere. A `test:behavioral` can run a directory of the Vitest suite in
one workspace and a Playwright project against a running api in another, and neither is a tier; a
`test:watch` or a `test:debug` belongs to the one workspace that declares it. What the vocabulary
refuses is a second name for a tier it already names (a `test:unit` beside `test`), because that is
how the same name came to mean different things in the first place.

A harness sits outside the tiers. It runs Playwright against the running apps, so it has no hermetic
suite to offer, and its scripts name its Playwright projects. The
[harness contract](./apps/harness/contract.md) states what it declares instead.

## Packages Outside the Workspace Toolchain

A package with its own lockfile and `node_modules` never inherits the root's hoisted
`@tooling/prettier` bins and cannot take that package as a devDependency, so it reaches both root
binaries by path rather than declaring its own Prettier dependency. A second copy would resolve
against a second lockfile that `yarn constraints` does not police (it only walks real workspaces),
so the two would drift, and two Prettier versions reading one config file produce two different
formattings.

```json
// Correct, in a package with its own lockfile: the root bin is reached by path, so one Prettier
// formats the whole repository.
{ "scripts": { "prettier": "../../node_modules/.bin/prettier-all" } }
```

```json
// Disallowed, the same package.json: a Prettier of its own, resolved through a lockfile
// `yarn constraints` never reads, so its version drifts from the root's.
{
  "scripts": { "prettier": "prettier . --check" },
  "devDependencies": { "prettier": "^3.6.2" }
}
```

These packages carry no lint surface: they sit outside the ESLint fan-out and the shared config does
not reach them, so they declare the formatting scripts and none of the lint surface.

## A Script Names the Workspace Whose Script It Runs

A script runs its own manifest's scripts as `yarn <script>`, and every other manifest's as
`yarn workspace <workspace> <script>`, naming the owner (the root's included, as `larder-monorepo`).

```json
// Correct, in a service's package.json: the owner is named, so no other manifest can shadow it.
{ "scripts": { "typecheck": "yarn workspace @tooling/monorepo libs:check sessions && tsc" } }
```

```json
// Disallowed, the same package.json: Yarn resolves this only while exactly one manifest in the
// project declares the name.
{ "scripts": { "typecheck": "yarn libs:check sessions && tsc" } }
```

The unnamed form works through a fallback rather than a lookup. Yarn runs a colon-named script the
calling workspace does not declare only while exactly one manifest in the project declares it, so
the call is correct on the day it is written and broken the day any other workspace declares the
same name, with no error at the edit that broke it and none until the call runs. Where the root and
a tooling workspace both declare `libs:check`, a bare `yarn libs:check` from the service resolves to
neither. Naming the workspace removes the dependence on what every other manifest declares, so the
call means one thing however the rest of the repository grows.

The same form reaches a tooling command one workspace runs, as the build guard in the service's
`typecheck` does. A `bin` is the route only for a script every workspace declares identically, such
as `prettier-all`, as the [tooling contract](./packages/tooling/contract.md) sets out. There every
workspace already depends on the package, whereas one workspace taking a dependency only to reach a
`bin` would pull its CI job into every change to that package. `yarn workspaces:check` reports a
workspace script that runs `yarn <name>` for a colon-named script its own manifest does not declare.

## A New Script Reaches Its Workspace Page

A script a package declares beyond the shared surface is named on that package's page under
[workspaces/](../../../reference/workspaces/index.md), in the same change that adds it.

The shared scripts (the formatting scripts and the lint surface) are deliberately not repeated
there. They are identical in every workspace, so a copy per workspace would be one place per
workspace to drift from one definition. The page points at
[the glossary](../../../reference/monorepo/structure/scripts.md) instead, and what it owes its
reader is exactly the set its own package adds.

Listing only the package's own scripts and pointing at the glossary for the rest holds only if
something checks it, because prose that omits a script reads exactly like prose that is complete: a
workspace gains a script and its page goes on reading as though the set were whole.
`yarn docs:scripts:check` enforces both halves: a package-specific script missing from its page is
an error, and so is a package that declares any shared script on a page naming neither the glossary
nor this page.

```text
✖ @larder/scheduling: declares seed:sessions, which the page never names
```

The check walks the workspaces the root `workspaces` array names and resolves each one's page
through the `workspace.docs` field of its manifest, rather than carrying a table of its own that
would need maintaining alongside the thing it checks. A workspace with no `docs` fails. The Python,
Rust and image packages are not workspaces, so the check never visits them and never asks them to
describe scripts they do not have.
