# @tooling/cspell

`@tooling/cspell` holds the project's own CSpell dictionaries, one file per family, and the driver
that checks, fixes and audits them.

## Sections

This module has no child pages. The workspace's primary information follows `## Content`.

## Content

`@tooling/cspell` lives at `tooling/cspell` and is a yarn workspace of the `tooling` sub-type, so it
roots at `src/`, ships what it holds rather than a build, and is consumed only while developing.

### What Belongs Here

This module describes what the package is, how it is structured, and how its pieces fit together.

### What Does Not

Three neighboring subjects have pages of their own:

| Not this                                             | It goes here instead                                                                      |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| When a word earns a dictionary entry, and which file | [Spelling](../../../../practices/code-quality/guardrails/spelling.md)                     |
| The rule about where a tooling module goes           | [Tooling Packages](../../../../practices/monorepo/structure/packages/tooling/contract.md) |
| The repository root the driver reads                 | [@tooling/lib](../lib/index.md)                                                           |

## Commands

There is no build script. The package ships what it holds, and its consumers resolve the `.mts`
modules directly.

```bash
yarn workspace @tooling/cspell dictionary:check   # also `yarn dictionary:check` at the root
yarn workspace @tooling/cspell dictionary:fix
yarn workspace @tooling/cspell dictionary:audit
yarn workspace @tooling/cspell test               # vitest; also: test:cov, test:integration
yarn workspace @tooling/cspell lint
yarn workspace @tooling/cspell typecheck
```

### The Dictionary Scripts

The dictionary scripts all run `src/scripts/dictionary.mts`, and the root scripts of the same names
delegate to them. Three scripts exist:

- **`dictionary:check`**: checks that every file under `src/dictionaries/` is sorted, deduplicated,
  and one lowercase word per line, with `#` comments and blank lines skipped; CI runs it
- **`dictionary:fix`**: rewrites each file sorted, deduplicated and lowercased, keeping its leading
  `#` header, then runs the check; a file with a comment or blank line after its first entry is
  reported and left alone rather than reordered
- **`dictionary:audit`**: runs the check, then a CSpell pass over the whole repository with every
  project dictionary emptied, and reports each entry no finding names as a candidate for removal

The audit never removes an entry and never fails over one, because a family file keeps its source's
full roster on purpose.

### The Integration Suite

The `test:integration` script runs `vitest run --config vitest.integration.config.mts` over the
specs named `*.integration.test.mts`, which the unit config excludes. Its one suite,
`tests/run-probe.integration.test.mts`, runs the audit's probe against the real `cspell` binary.

### The Shared Script Surface

The `lint` script is the everyday entry point into a surface every workspace declares identically:
`format`, `lint:errors` and the `eslint` scripts sit beside it. What each one costs and when to
reach for it is [Workspace Scripts](../../../monorepo/structure/scripts.md).

## Public Surface

The `exports` map declares one subpath, the dictionary definitions:

```json
{
  "exports": {
    "./dictionaries": "./src/dictionaries/index.mts"
  }
}
```

The one import from outside the package is the root `cspell.config.mts`, which reads
`ProjectDictionaries` from `@tooling/cspell/dictionaries`. Each definition carries an absolute path
resolved from the module's own location, so the root config never names this package's `src/`.

## Boundary

The package owns the vocabulary this repository adds to CSpell and the invariant that vocabulary is
held to. The CSpell configuration itself (which files are checked, the ignore patterns, the bundled
and locale dictionaries it imports) stays in the root `cspell.config.mts`, because what it describes
is the whole repository's layout rather than anything this package holds. The root's own `cspell`
dependency, the `@cspell/dict-*` packages that config imports, and the scripts that run a spelling
pass (`spelling:check` and its variants) stay at the root for the same reason.

Rendering CSpell's findings for GitHub is not this package's either: that belongs to the module that
renders every tool's output for GitHub.

### Why It Is a Workspace

A module earns a manifest when it buys something a caller can observe. This one does, on three
counts:

- **It is imported by name.** The root config reads the dictionary definitions from
  `@tooling/cspell/dictionaries`, which is what lets the word lists sit under `src/` without the
  root naming that directory.
- **It has dependencies of its own.** The probe drives `cspell` and the definitions are typed by
  `@cspell/cspell-types`, and a manifest is what puts both under the catalog.
- **It has its own test and typecheck boundary.** The driver's suite runs at 100% coverage in its
  own Vitest run, and `typecheck` covers its modules and specs alone.

## Source Layout

```text
tooling/cspell/
├── src/
│   ├── dictionaries/   # the word lists, one file per family, each with a `#` header
│   └── scripts/        # the command the dictionary scripts run
└── tests/              # the suite, one spec per unit
```

The driver's units sit at the root of `src/`, one concern to a module: the check of one file's
content, the fixing and listing of entries, the audit's CSpell pass, and the shared patterns and
result shapes. A reader starts from one of two entry points:

- **`src/scripts/dictionary.mts`**: the check, fix and audit command
- **`src/dictionaries/index.mts`**: the file `@tooling/cspell/dictionaries` exports, which
  re-exports the definitions `project-dictionaries.mts` declares for the root config

## Consumers

Three callers depend on this package:

- **The root `cspell.config.mts`**: reads the dictionary definitions
- **CI's `dictionary:check` step**: runs the invariant check
- **The check runner's spelling pass**: reads the dictionaries through the root config
