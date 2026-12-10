---
description:
  'ESLint configuration is shared and layered (a workspace spreads @tooling/eslint and adds only
  what is local), and lint runs through the narrow surfaces, never the full-scope scripts'
paths:
  - '**/eslint.config.*'
  - 'tooling/eslint/**'
select:
  acts: ['design-document']
  anticipates: ['**/.eslintrc*']
enforcement:
  - type: 'tool'
    by: ['workspaces:check']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['build.guardrails']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/guardrails/eslint.md -->

# ESLint Configuration Is Shared and Layered

<!-- illustrative-names: @larder/lib -->

Lint configuration is defined once, in the `@tooling/eslint` tooling workspace, and every workspace
consumes it through a thin config of its own:

```text
tooling/eslint/                  The shared configuration: domain modules, builders, constants
tooling/eslint/src/configs/base/     The composition and the per-domain modules it composes, internal
tooling/eslint/src/configs/public/   The opt-in modules, importable as 'configs/<name>'
<workspace>/eslint.config.mjs    Spreads the shared base and adds only what is local
```

- The package's `./configs/*` export resolves to `configs/public/` alone, so nothing under
  `configs/base/` is importable from a workspace.
- **Never fork the base.** A workspace never rebuilds the rule set locally, redeclares parser or
  language options, or registers a plugin the reusable package already provides.
- **The parser wiring belongs to the shared config.** `projectService: true` resolves each file
  against the nearest tsconfig, so a workspace never needs its own.
- **A file no tsconfig includes fails to parse, and takes the first rung that fits.**
  1. **Give the file a nested `tsconfig.json` as its nearest config, with emit off, such as
     `.storybook/tsconfig.json`.**
  2. **Use a build/check split, where the stray files sit inside `src/`: `tsconfig.json` is the wide
     surface and `tsconfig.build.json` the narrow gate.**
  3. **For a lone root-level file alone, use `allowDefaultProjectFor([...])` from
     `@tooling/eslint/rules`.** It is the last resort: at most 8 files per run, and never inside a
     dot-directory.

```js
// Correct: spread the base, name the React major, add only what is local.
import config from '@tooling/eslint';
import react19 from '@tooling/eslint/configs/react-19';

export default [...config, ...react19];
```

```js
// Disallowed: rebuilding the base. This workspace silently drifts from every other one, because the
// config still runs and enforces a different standard.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default [js.configs.recommended, ...tseslint.configs.recommended];
```

## Internal scopes are declared once

- **`InternalScopes` in `tooling/monorepo/src/config/scopes.mts`, which `@tooling/eslint/constants`
  re-exports, is the one declaration of every package-name scope a workspace carries.** The import
  order reads it to rank a workspace-scope import among the first-party imports, and
  `yarn.config.cjs` reads it to decide which dependencies resolve through `workspace:*`.
- **A new folder group or product scope is added there in the change that introduces it, and
  `yarn workspaces:check` fails a workspace whose name or target name carries a scope the list
  lacks.**
- **Never add a scope to the import-order pattern or to the constraints file directly.**

## The runner is inherited, the framework is named

- The composed base carries Vitest's rules, scoped to test and setup files by name, because Vitest
  is every workspace's unit-test runner, required by
  `docs/wiki/practices/monorepo/structure/testing.md`.
- **A workspace never names a runner module.**
- **A harness, whose specs run under Playwright, spreads `configs/harness` after the base, which
  switches every Vitest rule off.**
- **The root config spreads `configs/harness` too: specs outside every workspace run under
  `node --test`, and `vitest/no-import-node-test`'s fixer would rewrite their `node:test` import to
  `vitest`.**
- The composed base is framework-agnostic, with no default.
- **Add `configs/react-18` or `configs/react-19` only in a workspace that ships React.**
- The overlays are not interchangeable: React 19's rules ban `<Context.Provider>`, `forwardRef` and
  `useContext`, the correct and only forms on React 18, so the wrong overlay lints the workspace
  wrong. `configs/base/react.mjs` is the internal piece the overlays build on and has no export.
- **A plugin belongs in the workspace rather than the reusable package when it requires a runtime
  only that workspace has: `eslint-plugin-storybook` peers on `storybook`, so it stays local.**

## Compose the restricted-\* rules, never assign them

Flat config **replaces** a rule's options rather than merging them, so assigning one of the three
restricted rules directly deletes every repo-wide restriction, silently. Each has a builder in
`@tooling/eslint/rules`, and every assignment goes through it:

| Rule                           | Builder                          |
| ------------------------------ | -------------------------------- |
| `no-restricted-imports`        | `constructRestrictedImportsRule` |
| `no-restricted-syntax`         | `constructRestrictedSyntaxRule`  |
| `larder/no-deprecated-imports` | `constructDeprecatedImportsRule` |

- **Assign `no-restricted-imports`, `no-restricted-syntax` and `larder/no-deprecated-imports` only
  through `constructRestrictedImportsRule`, `constructRestrictedSyntaxRule` and
  `constructDeprecatedImportsRule` from `@tooling/eslint/rules`, never directly.**

```js
// Correct: the base restrictions survive and this workspace's are added to them.
import { constructRestrictedImportsRule } from '@tooling/eslint/rules';

rules: {
  'no-restricted-imports': constructRestrictedImportsRule({
    patterns: [{ group: ['node:fs'], message: 'This package must stay runtime-agnostic.' }],
  }),
}
```

```js
// Disallowed: every repo-wide ban is now gone from this workspace, and nothing says so.
rules: { 'no-restricted-imports': ['error', { patterns: [{ group: ['node:fs'] }] }] }
```

## The second import-restriction channel is a name, not a mechanism

Flat config resolves **one severity and one options object per rule id**, so a workspace cannot hold
an architectural ban at `error` and a migration in progress beside it under `no-restricted-imports`:
the second assignment replaces the first. A rule cannot settle it from the inside, because severity
is a config-level decision. `larder/no-deprecated-imports` is therefore a second rule id, and the
migration goes under it.

```js
// Correct: the architectural ban errors, and the imports still being migrated warn beside it.
rules: {
  'larder/no-deprecated-imports': constructDeprecatedImportsRule({ paths: DeprecatedLinkImports }),
  'no-restricted-imports': constructRestrictedImportsRule({ paths: [PageImport] }),
}
```

```js
// Disallowed: one rule id cannot carry both, so the page ban is gone from this workspace and the
// only signal is that nobody is reported for importing it any more.
rules: {
  'no-restricted-imports': constructRestrictedImportsRule({ paths: DeprecatedLinkImports }),
}
```

- **A migration in progress goes under `larder/no-deprecated-imports`, beside the architectural ban
  under `no-restricted-imports`, never in its place.**
- `larder/no-deprecated-imports` aliases core's own implementation, so the options schema, the
  matching and the reports are ESLint's.
- `configs/base/core.mjs` registers the plugin and leaves the rule unassigned: each workspace
  decides both what it restricts and at what severity.
- The rule introduces no new warn mechanism.
- **An assignment that warns goes through `withGrandfatheredRules` and records the rule id as
  measured migration debt, as any other grandfathered rule does.**

## A package a workspace cannot depend on has a rule named for it

An import being migrated off is a different statement from a package a workspace cannot depend on at
all: the package stays available while the first is converted, and no import of the second can be
right. The second is a rule named for the package, which implements its own check and takes no
options, so it needs no builder. Each is named `larder/no-<package>-dependency`, as
`larder/no-react-router-dependency` is: it reports every import of its package and that package's
subpaths, type imports included, and a workspace assigns it as a plain `'error'`.

```js
// Correct: the rule is named for the package, so the assignment states the whole constraint.
rules: { 'larder/no-react-router-dependency': 'error' }
```

```js
// Disallowed: the package is listed as a deprecated import, so the workspace is told to migrate off
// it when the constraint is that the workspace cannot depend on it at all.
rules: {
  'larder/no-deprecated-imports': constructDeprecatedImportsRule({ paths: ReactRouterImports }),
}
```

- **A package a workspace cannot depend on at all is banned by a rule named for it, assigned as a
  plain `'error'`, never listed as a deprecated import.**
- Each `larder/no-<package>-dependency` rule is registered and not assigned.
- **A workspace still importing the package records the rule id through `withGrandfatheredRules`**,
  which promotes it to `error` when the entry is deleted.

## A repo-wide ban gets a rule of its own, never an entry under a shared id

An entry under `no-restricted-syntax` inherits whatever severity each workspace set for that id, so
a ban the shared configuration states at `error` lands at `warn` wherever a workspace grandfathered
the rule for a migration of its own, and nothing reports the downgrade. A repo-wide ban is therefore
a rule in `tooling/eslint/src/plugins/larder/rules/`, named for the constraint it enforces, taking
no options, and assigned in the base composition. `larder/no-runtime-type-only-import` is one,
banning every reach for `@larder/lib/types` that survives compilation.

```js
// Correct, in configs/base/core.mjs: the ban has an id nothing else assigns, so a workspace
// grandfathering 'no-restricted-syntax' demotes that rule and leaves this one at error.
rules: { 'larder/no-runtime-type-only-import': 'error' }
```

```js
// Disallowed, in configs/base/core.mjs: the ban shares an id with whatever each workspace
// restricts, so it is a warning wherever that id is grandfathered.
rules: { 'no-restricted-syntax': constructRestrictedSyntaxRule({ restrictions: [TypeOnlyImport] }) }
```

- **A repo-wide ban is a rule in `tooling/eslint/src/plugins/larder/rules/`, named for the
  constraint it enforces, taking no options, and assigned in the base composition, never an entry
  under a shared id.**

## Severity is error, off, or the workspace-level migration constant

- **A rule is at `error` or it is not enabled.**

- **The shared configuration sets no warnings of its own**: every rule it enables by name is an
  error. A spread preset can ship one, and the module that spreads it overrides it to `error` beside
  the spread, as `configs/base/react.mjs` does for `testing-library/no-debugging-utils`.
- **Never add `GrandfatherRuleSeverity`, or any `'warn'`, to a module in `tooling/eslint`.**
- **A bare `'warn'` anywhere in any config is a policy violation: the rule deserves `error`, or the
  constant plus its comment, or `off` with its reasoning recorded where it sits.**
- Disabling a rule inline is governed by `docs/wiki/practices/code-quality/guardrails/eslint.md` and
  is rare.
- **Never reach for an inline disable to make new code pass.**

- **Grandfathering happens in the workspace config, and only when all three of the following hold.**

1. **The workspace still violates the rule _after_ the auto-fix pass, measured by running the linter
   and never assumed.**
2. **No fixer resolves the rule.**
3. **No count is recorded beside the entry, since a number in a comment goes wrong the first time a
   violation is fixed or added and nothing reports the drift.** Run the linter for the current
   figure.

- **Grandfathering goes through the `withGrandfatheredRules` transform from `@tooling/eslint/rules`,
  never an appended severity entry, which would re-enable the rule over earlier scoped `off`s.** The
  whole migration surface is one query:
  `git grep -l 'withGrandfatheredRules' -- '*eslint.config.mjs'`.
- **Every use of `withGrandfatheredRules` is temporary, and a rule that sits there indefinitely is a
  failed adoption.**
- **A change that clears a workspace's last violation of a grandfathered rule removes that rule from
  the workspace's list in the same change, unasked.**

- **A rule not adopted at `error` is off, never at `warn`, because a warn rule still autofixes.**
- **A rule judged useful but blocked from adoption is off with an entry in
  `docs/wiki/reference/workflows/eslint/eslint-deferred-rules.md` stating its purpose and the
  condition that unblocks it.**
- **A rule considered and declined is off as a recorded rejection.**
- **Grandfathering holds an adopted rule's measured backlog, never a rule that has not been
  adopted.**

### An Intentional `off` Is Scoped and Says Why

- **Every rule starts at `error`, in a new workspace as much as in the shared configuration: a
  workspace is created clean, never with rules softened until the code catches up.**
- **A rule is turned `off` only where it is wrong for a kind of file, scoped by `files` to those
  files, with a comment stating why.**
- **The reason is about the files, never about the effort of complying: a count of violations is a
  reason to grandfather, never a reason to turn a rule off.**

```js
// Correct, in a service's own eslint.config.mjs: scoped to its seed scripts, since a script run
// once from a terminal reports on its console, so the rule still binds everything else.
{
  files: ['src/seed/*.ts'],
  rules: {
    'no-console': 'off',
  },
}

// Disallowed: unscoped and unexplained, so it retires the rule for the whole workspace.
{ rules: { 'no-console': 'off' } }
```

### A Local File's Findings Are Reported as Warnings

A local file is one whose name, or the name of a directory above it, holds `.local.` or ends in
`.local`, or that sits under a directory named `local`; `LocalFilePatterns` in
`tooling/eslint/src/constants.mjs` declares the patterns.

- **`configs/base/local-files.mjs`, last in the composition, gives those files a processor that
  reports every error a rule raises as a warning, and leaves a file that could not be parsed at
  `error`.**
- **The processor sets no rule to `warn`: every rule stays at `error` for every other file, and a
  local file's warning is not a grandfathered rule.**
- **The patterns match the marker alone, qualified with the extensions the composition lints,
  because a `files` pattern makes every file it matches lintable and a bare `*.local.*` would hand
  ESLint a `.prettierignore.local` to parse.**
- **The processor asks git whether the file is ignored before lowering anything, so a tracked file
  carrying the marker keeps its errors.**
- The lint commands (`eslint-all` and `eslint-changed`) keep a local file's findings out of the exit
  status whatever their severity.
- **A file takes the last processor that matches it, so the entry sits last, after the JSON
  module's, and wraps the JSON files' own processor rather than replacing it.**

```js
// Correct, in configs/base/local-files.mjs: the findings are lowered for the local files alone,
// whatever rules apply to them.
{ files: [...LocalFilePatterns], processor: warningProcessor() }

// Disallowed: a rule lowered by name for the local files, which also turns the rule on for a kind
// of file that had it off.
{ files: [...LocalFilePatterns], rules: { 'no-var': 'warn' } }
```

## Every Workspace Carries the Same Format Config

`eslint.config.format.mjs` is the config `eslint:format:fast` runs: the auto-fixable rules alone,
with no type program. It is derived from the workspace's real config, so the file is identical in
every workspace, copied from a sibling unchanged, with no doc block on the call. The
`eslint-progress` wrapper sets `ESLINT_FORMAT_TYPE_AWARE` when it is given `--type-aware`.
`yarn workspaces:check` fails a workspace whose file differs by any byte, a comment included.

- **`eslint.config.format.mjs` is identical in every workspace, copied from a sibling unchanged,
  with no doc block on the call.**

```js
// Correct: <workspace>/eslint.config.format.mjs.
import { toFormatOnlyConfig } from '@tooling/eslint/dev';

import config from './eslint.config.mjs';

export default toFormatOnlyConfig(config, {
  includeTypeAware: process.env.ESLINT_FORMAT_TYPE_AWARE === '1',
});

// Disallowed: a second rule list, which drifts from eslint.config.mjs the first time either changes.
export default [{ rules: { 'perfectionist/sort-imports': 'error' } }];
```

- **`eslint:format:fast` never substitutes for the full lint anywhere that verifies: not in the
  check runner's passes at `Stop` and at a commit, which run every program-free rule, and never in
  CI.**

## Do not "clean up" the version pins

`eslint-plugin-react` declares no ESLint 10 support and partially breaks against it. Three things in
`configs/base/react.mjs` and its overlays look like oversights and are not:

- **`settings.react.version` is pinned rather than `'detect'`, which calls a removed context API and
  throws.**
- **`react/forward-ref-uses-ref` and `react/jsx-filename-extension` are absent, because enabling
  either throws at load.**

`@eslint-react/no-forward-ref` covers `react/forward-ref-uses-ref`, and the compiler, which rejects
JSX in a `.ts` file, covers `react/jsx-filename-extension`.

- **Re-test against the pinned versions before touching any of the three.**

Two more constraints hold the plugins this config composes:

- **New React rules come only from `@eslint-react`, never from the legacy plugin, and a legacy rule
  is switched off in the same change that enables its modern equivalent.**
- **`eslint-plugin-yml` stays on its v1 line: v3 registers YAML through ESLint's languages API,
  under which every unscoped rule in the composition hard-errors on `.yml` files.**

## A rule runs at the tier its timing allows, and a fixable violation is left to the fixer

`tooling/eslint/src/agents/rule-scope.mts` decides when each rule runs, at one of three triggers:

| Trigger           | Scope            | Runs                                                                                        |
| ----------------- | ---------------- | ------------------------------------------------------------------------------------------- |
| After an edit     | The one file     | Prettier alone; a machine's `checks.config.local.mts` may add the edit-safe guardrail rules |
| `Stop`            | The changed set  | Every rule that runs without a type program                                                 |
| On request and CI | `eslint:changed` | The rules that need a type program                                                          |

- **A newly enabled rule needs no entry: a program-free rule lands at `Stop` and a type-aware one on
  request.**
- **An entry is written only to promote a rule to the `edit-safe` tier or to withhold its fixer
  there.**
- Which rules are left to the fixer is `docs/wiki/practices/write-scope.md`.
- **A type-aware fix is a request, never a `Stop`: the type-aware rules that have a fixer, such as
  `@typescript-eslint/dot-notation`, ride through `eslint:changed`.** The On Request table of
  `docs/wiki/reference/ai/rule-scope.md` lists them.
- The schedule the runner reads is `docs/wiki/reference/workflows/checks/schedule/index.md`, and
  what each invocation costs is `docs/wiki/reference/workflows/checks/schedule/tradeoffs.md`.

## Lint the files you changed, never the whole workspace

The bare `eslint` script builds a type-aware program over everything the workspace owns before it
reports a single finding, which is minutes with no output. The narrow paths, the denial of the
full-scope scripts and the lint a branch that moved a root lint input runs are
`docs/wiki/practices/workflow/verification-commands.md`.

- `eslint:cached` earns its keep only once the shared config is stable. ESLint drops the whole cache
  when the configuration changes, so on a branch that edits `tooling/eslint` it degrades to a full
  run every time.
