# @tooling/eslint

`@tooling/eslint` holds the shared ESLint configuration every workspace spreads, plus the lint CLI
support it ships.

## Sections

1. [The larder Plugin](./larder-plugin.md): The namespace for the ESLint rules this repository
   writes itself, and the rules in it
2. [The ESLint Formatter](./formatter.md): What `eslint-all` and `eslint-changed` print by default,
   the variables that set it, and the bin that renders a saved report

## Content

`@tooling/eslint` lives at `tooling/eslint` and is a yarn workspace. It is the single shared ESLint
configuration and the machinery around it. Every workspace's `eslint.config.mjs` spreads this
package's exports and adds only what is local to that workspace. The composition contract is argued
in `docs/wiki/practices/monorepo/guardrails/eslint.md`, and the catalog of deliberately deferred
rules is `docs/wiki/reference/workflows/eslint/eslint-deferred-rules.md`.

### What Belongs Here

This module describes what this package is, how it is structured, and how its pieces fit together.

### What Does Not

Two neighboring subjects have homes of their own:

| Not this                          | It goes here instead                         |
| --------------------------------- | -------------------------------------------- |
| A convention its code must follow | [practices/](../../../../practices/index.md) |

## Boundary

A module belongs here when it is about ESLint's rules: a config module, a plugin rule, the
rule-scope catalog, a wrapper around the ESLint binary.

Four neighboring subjects live elsewhere:

| Not this                                                       | It goes here instead                 |
| -------------------------------------------------------------- | ------------------------------------ |
| The check schedule and the hook override registry              | `@tooling/agents`                    |
| A plugin needing a runtime only one workspace has, `storybook` | That workspace's own config          |
| A rule one workspace grandfathers                              | That workspace's `eslint.config.mjs` |
| Compiler settings                                              | `@tooling/tsconfig`                  |

The check schedule and the hook override registry sit in `@tooling/agents` because neither imports
ESLint and neither is about it: the schedule spans three checkers and the registry covers every
hook. The check runner and the settings validator import them from there.

## Source Layout

The source is organized by the surface each folder serves:

```text
tooling/eslint/
├── src/
│   ├── agents/          # the rule-scope catalog an agent session reads
│   ├── configs/
│   │   ├── base/        # internal composition modules
│   │   └── public/      # the entry points workspaces import
│   ├── plugins/
│   │   └── larder/     # the one plugin this repository authors
│   ├── scripts/         # the bin entries
│   └── support/
│       ├── cli/         # what eslint-all and eslint-changed share
│       ├── dev/         # the derived configs
│       └── rules/       # option builders and frozen rule data
└── tests/
```

The `configs/` split is load-bearing: `public/` is reachable through the export map, `base/` is not,
so a workspace cannot compose the internal modules directly. `base/index.mjs` is the composition
rather than a barrel: it imports its siblings and spreads them into one ordered array, and
re-exports none of them.

`agents/` holds the rule-scope catalog alone, read by `support/dev/`, by the progress wrapper and by
`@tooling/agents`. The catalog follows the terms `docs/wiki/practices/monorepo/scripts.md` sets for
every `.mts` module:

- **Erasable syntax only**: Node runs the module directly
- **Parsed data**: the catalog validates its own data with `zod` and exports the parsed value rather
  than the literal, so a malformed entry fails at import rather than being read as a rule that
  silently landed in the wrong tier

`plugins/` and `support/rules/` are different surfaces despite the neighboring names. `plugins/`
holds the ESLint rules this repository writes itself, published under the `larder` namespace;
`support/rules/` holds the **option builders** a workspace config calls, for rules that already
exist, and no rule implementations at all. What the plugin is for, what it publishes and what a rule
owes before it lands there is [The larder Plugin](./larder-plugin.md).

## The Export Map

`package.json` declares one subpath per surface:

- **`.`**: the base composition, Vitest's rules included and framework-agnostic
- **`./configs/*`**: the public entry points, which map to `src/configs/public/` alone
- **`./rules`**: the option-builder barrel, holding the `no-restricted-*` builders, the
  grandfathering transform, the test-file patterns and the project-service allowance
- **`./dev`**: the derived configs
- **`./agents/rule-scope`**: the rule-scope catalog
- **`./external-references`**: the external-reference matcher, which the markdown validator in
  [@tooling/docs](../docs/index.md) runs over the tracked markdown outside the engineering journal
- **The shared constants and the disable catalog**: subpaths of their own

The public entry points are opt-in modules a workspace names in its own config array:

- **`configs/react-18` and `configs/react-19`**: the React major, which a workspace that ships React
  names
- **`configs/harness`**: switches off the base's Vitest rules for a harness, whose specs run under
  Playwright
- **`configs/node-run`**: keeps `/index.mts` in the imports of a workspace whose TypeScript Node
  runs directly

The `./dev/configs`, `./dev/rule-meta` and `./dev/tier-config` subpaths each publish one file of
`support/dev/` beside the barrel. The `./rules` and `./dev` barrels each have a test asserting their
key set, so a surface change is deliberate.

The `./disable-catalog` subpath sits outside the `./rules` barrel because no workspace config reads
it; a check in [@tooling/docs](../docs/index.md) holds it to the prose copies that render it.

### How @tooling/agents Reaches the Derived Configs

`@tooling/agents` reaches `support/dev/` through the three `./dev/*` subpaths:

- **`tier-config.mts`**: `toTierConfig`
- **`rule-meta.mts`**: the rule metadata reader
- **`configs.mts`**: `loadWorkspaceLintConfig` and `loadWorkspaceLintConfigs`, which import and
  parse each workspace's `eslint.config.mjs` for a caller that derives a tier from it

## Scripts and CI

The workspace declares the standard formatting and lint surface every workspace carries, catalogued
in [Workspace Scripts](../../../monorepo/structure/scripts.md). It lints itself with the
configuration it publishes, so a rule that breaks this package breaks every consumer.

Its package-specific scripts are `test` and `test:cov`, both Vitest, `test:integration`, and
`typecheck`, which runs `tsc` over every `.mts` file in the package. The `eslint` scripts print
through the package's formatter, which [The ESLint Formatter](./formatter.md) describes.

Each command in `src/scripts/` is published as a `bin` entry of its own name and run by that name
rather than imported. `eslint-progress` backs `eslint:format:fast`, `eslint-all` the full-scope
`eslint` scripts and `eslint-changed` the `:changed` ones. `src/scripts/` holds no importable module
and is reachable through no subpath.

### The Rule Census

`eslint-rule-census <rule id>`, run from the root as `yarn eslint:rule-census <rule id>`, counts one
rule's findings in every workspace that declares an `eslint` script and in the root's own files.
Each workspace is linted in a process of its own, with that workspace's `eslint.config.mjs`, and
ESLint's `ruleFilter` keeps only the named rule running. One process per workspace keeps a
workspace's type program out of the heap the others use: a single process over every workspace ran
out of memory.

The ledger lists, for each workspace, the findings at `error` and at `warn`, the total and the count
under each message id, then one total line. A workspace that grandfathers the rule reports at
`warn`, so the ledger is the measurement that decides whether a workspace keeps its grandfather
entry. A workspace that configures the rule and has no findings reads zero, which means its entry
can go, and a workspace whose configuration never names the rule is listed as off rather than as a
clean zero.

The census never reads a failure as zero. A workspace whose process crashes, exits non-zero, prints
something other than the report or hits a parse error is listed as failed, its own error output is
printed beside the row, and the command exits 1. It also exits 1 when no workspace configures the
rule, which is what a mistyped rule id looks like, and when one file has findings in two workspaces'
results. Machine-local files are left out, so none adds a finding CI cannot see.

| Argument                     | Effect                                                                        |
| ---------------------------- | ----------------------------------------------------------------------------- |
| `<rule id>`                  | The rule to count, such as `larder/no-finite-set-branching`; required         |
| `--json`                     | Prints the ledger's data as JSON in place of the text                         |
| `--workspace <name or path>` | Counts only that workspace, by package name or path from the root; repeatable |
| `--max-old-space-size <mb>`  | Sets the heap each process gets, which has a raised default                   |

### The Integration Suite

The `test:integration` script runs `vitest run --config vitest.integration.config.mts` over the
specs named `*.integration.test.mts`, which the unit config excludes. Its one suite,
`tests/agents/rule-scope.integration.test.mts`, checks the rule-scope override map against the real
ESLint configuration of every workspace. The suite loads each workspace's config rather than a
fixture, and resolves the config of a real file in a sample of workspaces.

### The CI Job

CI's `tooling-lint` job runs the workspace's `eslint` and `prettier` scripts through the shared lint
action, and its `tooling-tests` and `tooling-typecheck` jobs run `test:cov` and `typecheck`. Those
jobs hold three things:

- **The prettier-agreement guard**: the `prettier` script
- **The coverage gate**: 100% over `agents/`, `plugins/`, `support/cli/`, `support/dev/` and
  `support/rules/`, from `test:cov`
- **The type check**: `typecheck`

### The Lint Action's Gate on Changed Lines

Every job that uses the lint action (`.github/actions/lint/action.yml`) checks out with full history
(`fetch-depth: 0`, `filter: blob:none`), because the gate measures a pull request from its merge
base with the base branch. After the ESLint step, the action does four things:

1. **Writes the changed-lines document**: on a pull request it runs the workspace's `lint-delta`
   script with `--results <report> --base origin/<base branch> --changed-lines <file>`. The script
   prints each blocking warning as `file:line:column`, rule and message and writes the document of
   lines the pull request changed. Git's rename-aware diff produces the document, which leaves out a
   hunk that only re-lays out code (reflow, re-indent), lists only the lines a move edited in a
   moved or renamed file, gives a new file all of its lines, and is written by a step whose own exit
   code fails nothing and which a run for no pull request skips.
2. **Renders the report**: `eslint-report` renders the report with the changed-lines document, and
   the action appends the result to the job summary.
3. **Publishes annotations and gates**: `annotate --no-listing` publishes the findings without
   printing the raw listing to the log, and with `--fail-on-changed-lines --changed-lines <file>` it
   fails on a warning on a line the document lists, unless a rule the gate exempts reports it. It
   reads the document instead of GitHub's per-file patches, so gating needs no pull request number.
4. **Fails the job**: the final step fails on ESLint's exit code or on the publish step's gate.

The one case the gate gives up is a warning a change causes on a line it did not touch, which stays
a non-blocking annotation.

#### Rules Exempt on Changed Lines

`ChangedLineExemptRules`, in `tooling/monorepo/src/config/lint.mts`, lists the ESLint rules whose
warnings are exempt on changed lines, and it holds `larder/no-deprecated-imports`. Exempting another
rule is one entry in that list. `isExemptFromChangedLines`, in
`tooling/monorepo/src/model/lint/exemptions.mts` and exported from `@tooling/monorepo/model`, is the
one predicate every decider asks: `LintReport.blockingWarnings`, the lint digest, `annotate`'s gate,
`lint-delta` and the check runner's ESLint family.

A warning from a listed rule never blocks for being on a changed line. It does not fail the lint
action's gate, does not fail `lint-delta` in either of its modes, and is not held at `Stop` or at a
commit by the `eslint` cell. It stays in the ESLint report, and `annotate` still publishes it as an
annotation on the pull request. The report lists it among the ordinary warnings, never under
"Warnings on changed lines", and the footer's "on changed lines" count leaves it out, so that
section and count match what the gate blocks on. An error is unaffected: it fails the job, the run
or the commit whichever rule reports it.

A rule is on the list because it reports migration debt on a line the change itself has to rewrite.
Deprecating a module moves it to a legacy path, which rewrites the import line of every consumer, so
`larder/no-deprecated-imports` reports each consumer on a changed line although the branch added no
use of the deprecated module. The cost of the exemption is that a use of a deprecated module a
branch does add is reported and never blocks.

## The Agent Surface and the Derived Tiers

`agents/rule-scope.mts` is what an agent session reads about when a rule runs. Its declarations
carry the tiers (`RuleTiers`), the postures (`RulePostures`), the guardrail rules promoted to
`edit-safe` (`RuleScopeOverrides`) and the derivation every other rule takes from its metadata
(`derivedScope`, which `scopeOf` applies to each rule the overrides do not name).

`support/dev/` derives every configuration this package runs beside the real one, from the same
metadata, so none is hand-kept and none can drift from the config it projects:

| Derived config                                                              | Holds                                                                                                              | Parser options | Cache                            |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------- | -------------------------------- |
| `toFormatOnlyConfig(config)`, the fast pass                                 | Every fixable rule that needs no program                                                                           | stripped       | `.eslintcache.format`            |
| `toFormatOnlyConfig(config, { includeTypeAware })`, the `--type-aware` pass | Every fixable rule, the type-aware ones included                                                                   | kept           | `.eslintcache.format.type-aware` |
| `toTierConfig(config, 'edit-safe')`                                         | The guardrail rules the catalog promotes: the sorters, `import-x/order`, `@stylistic/max-len`, `prettier/prettier` | stripped       | `.eslintcache.edit-safe`         |
| `toTierConfig(config, 'program-free')`                                      | Every program-free rule, fixable or not                                                                            | stripped       | `.eslintcache.program-free`      |

Each derived config keeps every rule the source explicitly disables, so a derived pass can never fix
under a rule the full lint has turned off, and each appends `reportUnusedDisableDirectives: 'off'`,
so a directive suppressing a rule the derivation dropped is not deleted as unused. One cache per
derived config is what keeps them from evicting each other: ESLint drops a cached result whenever
the configuration that produced it changes, so two configs sharing one file would each wipe the
other's cache on every alternation.

### The Stop Pass Builds No Type Program

The type-aware rules that have a fixer, such as `@typescript-eslint/dot-notation`, are the rows
marked `yes` in the Fixer column of the On Request table in `docs/wiki/reference/ai/rule-scope.md`.
`toTierConfig` drops them from every tier unless `includeTypeAware` is passed, because building the
program is the cost the full lint pays and a handful of hand-makeable rewrites does not earn it at
the end of every turn. They ride on request through `eslint:changed`, at a commit through the
schedule's `eslint-typed` check, and in CI. No pre-check for their violations exists, because none
is cheaper than the check itself: detecting a violation of a type-aware rule needs the program, and
a heuristic without one is a guess presented as a check.

### The Fast Pass Accepts a File List

The fast pass, the `eslint-progress` bin, lints the paths it is given, and the whole workspace only
where it is given none, so the command below formats those two files and nothing else:

```bash
yarn workspace <w> eslint:format:fast src/a.ts src/b.ts
```

`eslint-all.mts` and `eslint-changed.mts` take no paths, and lint through `runLint` in
`support/cli/lint.mts`.

### The Check Runner Skips the Wrapper

The check runner imports each workspace's `eslint.config.mjs`, derives the tier, and runs the ESLint
Node API with a per-finding `fix` predicate. That predicate is the only way to rewrite Prettier's
layout and report a sorter on the same file in one pass.

### Reading a Tier's Rules

The `eslint-progress` bin's `--scope <tier>` flag prints the rules a tier derives from the
workspace's own `eslint.config.mjs`, with the posture each takes, instead of running ESLint:

```bash
yarn workspace <w> eslint:format:fast --scope program-free
```

The repository-wide form of the same derivation is `docs/wiki/reference/ai/rule-scope.md`, which
`yarn docs:rule-scope` renders and CI checks on drift.

## Rule Severity

Every rule the shared configuration enables is an `error`. The single sanctioned `warn` is
`GrandfatherRuleSeverity` (`constants.mjs`), applied in a workspace config through
`withGrandfatheredRules` to hold a pre-existing backlog off CI while it is worked down. The policy
is argued in `docs/wiki/practices/monorepo/guardrails/eslint.md`.

A local file's findings are lowered to warnings without any rule's severity changing, by the
processor in `configs/base/local-files.mjs`, last in the composition; a tracked file carrying the
marker keeps its errors.

## Plugin Version Constraints

Two React plugins run outside their declared ESLint peer range:

- **`eslint-plugin-react` 7.37**: declares support up to ESLint 9.7 and partially breaks on ESLint
  10, because two rules and the `'detect'` version path call context APIs ESLint 10 removed, which
  `configs/base/react.mjs` records for the two rules and each public React overlay for `'detect'`
- **`eslint-plugin-jsx-a11y` 6.10**: declares support up to ESLint 9 and works regardless

Nothing upstream promises that either keeps working.

### The Re-Verification Trigger Is an ESLint 10 Minor Bump

`docs/wiki/practices/monorepo/guardrails/eslint.md` requires re-testing before the React pins and
absences in `configs/base/react.mjs` change. A bump of the catalog's `eslint` entry to a new 10.x
minor makes that re-test due without anyone touching the config, because both plugins already lint
on an ESLint they never declared support for.

The verification runs against the new ESLint in a scratch project outside the repo. It lints a real
file on disk through the `ESLint` Node API, since `lintText` against a virtual path fails at
`projectService` before any rule loads.

### React Version Settings Derive From the Catalog

The two React overlays pin their `settings` version to a literal because `'detect'` crashes under
ESLint 10. The literal is read from the repository's `.yarnrc.yml` by `reactCatalogVersion` in
`support/rules/react-versions.mjs`, so a catalog bump moves the settings with it. The `react18`
named catalog is referenced by name from `configs/public/react-18.mjs`, so renaming it means
updating that file in the same change.

### Every `@eslint-react` Rule Has Two Ids

`@eslint-react/eslint-plugin` v5 exposes every rule under two ids: the bare name and an
`x-`-prefixed alias, so `no-forward-ref` and `x-no-forward-ref` name the same rule. Both resolve, so
a mis-prefixed id raises no unknown-rule error anywhere: it enables the real rule under the
unconventional id, reports then carry that id, and a disable directive or a grep naming the bare
form no longer matches. The shared configuration uses bare names only.

```js
// Correct: the bare id, the only form the shared configuration uses.
'@eslint-react/no-forward-ref': 'error',

// Disallowed: the same rule under its alias. No error fires, but reports and directives now
// disagree with every bare-name site.
'@eslint-react/x-no-forward-ref': 'error',
```
