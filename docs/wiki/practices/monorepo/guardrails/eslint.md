<!-- Rule-sync: 7f76eb3bb9f8 -->

# ESLint Configuration Is Shared and Layered

<!-- illustrative-names: @larder/lib -->

<!-- Parity: keep in sync with .rule-library/monorepo/guardrails/eslint.md and
.github/instructions/monorepo/guardrails/eslint.instructions.md -->

Lint configuration is defined once, in the `@tooling/eslint` tooling workspace, and every workspace
consumes it through a thin config of its own:

```text
tooling/eslint/                  The shared configuration: domain modules, builders, constants
tooling/eslint/src/configs/base/     The composition and the per-domain modules it composes (internal)
tooling/eslint/src/configs/public/   The opt-in modules, importable as 'configs/<name>'
<workspace>/eslint.config.mjs    A thin config that spreads the shared base and adds only local rules
```

The `./configs/*` subpath of the package's exports map resolves to `configs/public/` alone, so the
internal half is not importable from a workspace at all: the exports map, not a convention, enforces
the boundary.

A workspace that forks the base, redeclares parser or language options, or reaches for a plugin the
reusable package already registers is a defect, regardless of what it sets.

## Why ESLint Is Per-Workspace Where Prettier Is Root-Only

The asymmetry with [Prettier](./prettier.md) is forced, not stylistic. Type-aware linting works by
building a TypeScript program, and it must be built from _the workspace's own_ tsconfig (its
`include` surface, its `paths`, its compiler options). A single root config cannot supply that: the
workspaces do not share one tsconfig, so a root-only ESLint config would build the wrong program or
none, and the type-aware rule family would silently degrade into syntax checking.

Formatting has no type program and nothing per-workspace to resolve, which is why Prettier is one
root config and a local override there is a defect. **ESLint's per-workspace pattern exists because
the type system demands it; Prettier's single-config pattern exists because uniformity is the entire
point of a formatter.** Each tool has the topology its job requires.

The parser wiring still lives in the shared config, not in the workspace. `projectService: true`
resolves each linted file against the nearest tsconfig automatically, so per-workspace lint runs get
the right program with no local wiring, and each run builds a bounded program rather than one
monolith spanning the repo.

## What a Workspace Config May Contain

```js
// Correct: spread the base, name the React major, add only what is local.
import config from '@tooling/eslint';
import react19 from '@tooling/eslint/configs/react-19';

export default [...config, ...react19];
```

```js
// Disallowed: rebuilding the base locally. This workspace now drifts from every other one, and
// nothing reports it: the config still runs, and enforces a different standard.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default [js.configs.recommended, ...tseslint.configs.recommended];
```

Legitimate local additions are of three kinds:

- Import boundaries scoped to the workspace
- A plugin genuinely local to that workspace
- A documented allowance

A plugin belongs in the workspace rather than the shared package when it requires a runtime only
that workspace has: `eslint-plugin-storybook` peers on the `storybook` package, so it registers in
the workspace that runs Storybook rather than in `tooling/eslint`.

## Internal Scopes Are Declared Once

The import order ranks an import from any workspace's scope (`@larder/`, `@tooling/`, `@ui/` and the
product scopes) beside the other first-party imports rather than among the third-party packages. It
reads those scopes from `InternalScopes` in `tooling/monorepo/src/config/scopes.mts`, which
`@tooling/eslint/constants` re-exports, the one declaration of every package-name scope a workspace
carries, and `yarn.config.cjs` reads the same list to decide which dependencies resolve through
`workspace:*`.

Three readers need the scopes (the import order's catch-all group, its internal-import pattern, and
the constraints), and a copy per reader falls behind without a sound. An import from a scope a copy
lacks still sorts, but in the wrong group, and a dependency on it is still checked, but against the
catalog. So there is one list, a new folder group or product scope is added to it in the change that
introduces it, and `yarn workspaces:check` fails a workspace whose name or target name carries a
scope the list lacks: the omission is caught when the workspace is created rather than when someone
notices an import in the wrong place. A scope is never added to the import-order pattern or to the
constraints file directly.

## The Runner Is Inherited, the Framework Is Named

Vitest is every workspace's unit-test runner, and
[Workspace Test Configuration](../structure/testing.md) requires it of every workspace from the
change that creates it. Its rules are therefore part of the composed base, scoped to test and setup
files by name, and a workspace never names a runner module: a rule set every suite needs is one a
workspace can only get wrong by having to ask for it.

A harness is the one workspace whose specs run under another runner. It drives the deployed apps
through Playwright, so it spreads `configs/harness` after the base, which switches every Vitest rule
off rather than judging a Playwright spec against a runner it never runs under. The root config
spreads `configs/harness` too, because no suite outside a workspace runs under Vitest: the
adjudication idle scaler sits outside every workspace and runs its specs under `node --test`, and
`vitest/no-import-node-test` would otherwise rewrite each spec's `node:test` import to `vitest`,
breaking the run its fixer claims to correct.

The React major is the opposite case: the composed base is framework-agnostic, and a workspace that
ships React names `configs/react-18` or `configs/react-19`. There is no default, and that is
deliberate. Most workspaces ship no React at all, and making them load four React plugins (one of
them type-aware) to evaluate rules that can never fire is pure cost. More importantly, **a React 19
rule is actively wrong on React 18**: the overlay bans `<Context.Provider>`, `forwardRef` and
`useContext`, which are the correct and only forms on 18. Defaulting either way would silently lint
one of the two majors wrong, so the workspace states which it is. `configs/base/react.mjs` is the
shared piece the overlays build on and sets no React version on its own, which is why it sits on the
internal side of the split and has no export of its own to import. The React overlays persist as
long as two majors do.

## JSON and YAML Are Linted for Correctness, Formatted by Prettier

The `json` and `yml` modules lint the structured-data formats (a malformed `.json` or a YAML
duplicate key fails lint), while Prettier keeps sole ownership of their layout. `package.json` and
the lockfile are exempt because yarn owns them end to end, and editor/tsconfig JSON is treated as
JSONC. The yml plugin is deliberately pinned to its v1 line: v3 registers YAML through ESLint's
languages API, under which every unscoped rule in the composition hard-errors on `.yml` files.

## Files Outside Every tsconfig

`projectService` resolves each file against the nearest tsconfig, so a file no tsconfig includes
fails to parse at all. Such a file is resolved by one of three rungs, in order of preference:

1. **A nested `tsconfig.json`** as the file's nearest config: `.storybook/tsconfig.json` where
   Storybook wiring exists. Emit stays off, and the config exists for the linter and the editor.
2. **A build/check split** where the stray files live inside `src/`: the workspace's `tsconfig.json`
   is the wide surface and `tsconfig.build.json` the narrow gate its `build`/`typecheck` run.
3. **`allowDefaultProjectFor([...])`** from `@tooling/eslint/rules`, only for lone root-level files
   (a runner config no tsconfig includes). Two hard limits make it the last resort, both verified:
   at most 8 files per run, and it never works for files inside dot-directories.

## Composing the Restricted Rules

Flat config **replaces** a rule's options rather than merging them, so assigning one of the three
restricted rules directly deletes every repo-wide restriction, silently and with no error. All three
are composed through a builder, each exported from `@tooling/eslint/rules`:

| Rule                           | Builder                          |
| ------------------------------ | -------------------------------- |
| `no-restricted-imports`        | `constructRestrictedImportsRule` |
| `no-restricted-syntax`         | `constructRestrictedSyntaxRule`  |
| `larder/no-deprecated-imports` | `constructDeprecatedImportsRule` |

```js
// Correct: the base restrictions survive, and this workspace's are added to them.
import { constructRestrictedImportsRule } from '@tooling/eslint/rules';

rules: {
  'no-restricted-imports': constructRestrictedImportsRule({
    patterns: [{ group: ['node:fs'], message: 'This package must stay runtime-agnostic.' }],
  }),
}
```

```js
// Disallowed: every repo-wide ban is now gone from this workspace, and nothing says so.
rules: {
  'no-restricted-imports': ['error', { patterns: [{ group: ['node:fs'] }] }],
}
```

## Why There Are Two Import-Restriction Rules

`larder/no-deprecated-imports`, the third rule the builders compose, looks like a duplicate of
`no-restricted-imports` and is not. Flat config resolves **one severity and one options object per
rule id**, which is the same mechanic the builders exist for, read one level up: a workspace that
assigns `no-restricted-imports` twice keeps only the second assignment, and a workspace that assigns
it once has to pick a single severity for everything it restricts.

Those two facts collide as soon as a workspace is migrating off an import. The architectural bans
(reach past the application's own page, import through a barrel) describe mistakes, and they belong
at `error`. An import being migrated off describes a state the codebase is currently in, and holding
it at `error` gates the branch on finishing a conversion the change was not about. Neither is the
wrong severity; they are different questions sharing one name.

A rule cannot settle the collision from the inside. Severity is a config-level decision: there is no
`meta` field for it, no option, and no hook an implementation can reach, so nothing a rule does can
make some of its own reports warn and others error. The only lever left is a second rule id.

A second rule id is all `larder/no-deprecated-imports` is. It aliases core's own
`no-restricted-imports` implementation rather than reimplementing it, so the options schema, the
matching and the reports are ESLint's, and the whole of what the alias buys is a name whose severity
is decided separately:

```js
// Correct: the architectural ban errors, and the imports still being migrated warn beside it.
rules: {
  'larder/no-deprecated-imports': constructDeprecatedImportsRule({ paths: DeprecatedLinkImports }),
  'no-restricted-imports': constructRestrictedImportsRule({ paths: [PageImport] }),
}

// Disallowed: one rule id carries both lists at one severity, so either the migration gates the
// branch at error or the architectural ban drops to a warning beside it.
rules: {
  'no-restricted-imports': constructRestrictedImportsRule({
    paths: [PageImport, ...DeprecatedLinkImports],
  }),
}
```

Two consequences follow, and both are easy to get backwards.

`larder/no-deprecated-imports` is **registered and not assigned**. `configs/base/core.mjs` supplies
the name and no restrictions, so nothing is warned about repo-wide by default and a workspace
decides both what it restricts and at what severity. That keeps the plugin itself internal, reached
through the base composition rather than imported, and keeps a framework-specific ban out of the
framework-agnostic composition.

It also introduces **no new warn mechanism**. An assignment that warns goes through
`withGrandfatheredRules` and records the rule id as measured migration debt, exactly as any other
grandfathered rule does, so the whole migration surface stays greppable through the one query. The
second name buys a separate severity; it does not buy an exemption from the severity policy every
grandfathered rule answers to.

## A Package a Workspace Cannot Depend On Has a Rule Named for It

An import being migrated off is a different statement from a package a workspace cannot depend on at
all. The first says the package stays available while its uses are converted; the second says the
workspace's manifest has no business declaring it, so no import of it can be right. The second is
not a deprecation, so it is not an entry under `larder/no-deprecated-imports`: it is a rule named
for the package, and its report says the workspace cannot depend on it.

Each is named `larder/no-<package>-dependency`, as `larder/no-react-router-dependency` is for
`react-router`. Each implements its own check, which reports every import, re-export, dynamic
import, `import()` type, `import x = require()` and `require()` call of its package and that
package's subpaths, type imports included, and it takes no options, so it needs no builder and a
workspace assigns it as a plain `'error'`:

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

Each such rule is registered and not assigned, like `larder/no-deprecated-imports`, and a workspace
still importing the package records the rule id through `withGrandfatheredRules`, which promotes it
to `error` when the entry is deleted.

## A Repo-Wide Ban Gets a Rule of Its Own, Never an Entry Under a Shared Id

The one-severity-per-rule-id mechanic also decides where a ban that binds **every** workspace lives,
and here it points the other way: the rule is assigned in the base composition rather than left to
each workspace, and it still needs an id of its own.

An entry under `no-restricted-syntax` inherits whatever severity each workspace set for that id. A
ban the shared configuration states at `error` therefore lands at `warn` in every workspace that
grandfathered the rule for a migration of its own, and the workspace most likely to be mid-migration
is the one whose sources every other workspace compiles: a shared UI package with no build step is
compiled from source by every application that imports it, so a violation there ships passing and
fails in each of those applications alike. Nothing reports the downgrade, because from ESLint's side
nothing went wrong: one id, one severity, exactly as configured.

So a repo-wide ban is written as a rule under
[`tooling/eslint/src/plugins/larder/rules/`](../../../../../tooling/eslint/src/plugins/larder/rules),
named for the constraint it enforces:

```js
// Correct, in configs/base/core.mjs: the ban has an id nothing else assigns, so a workspace
// grandfathering 'no-restricted-syntax' demotes that rule and leaves this one at error.
rules: {
  'larder/no-runtime-type-only-import': 'error',
}
```

```js
// Disallowed, in configs/base/core.mjs: the ban shares an id with whatever each workspace
// restricts, so it is a warning wherever that id is grandfathered.
rules: {
  'no-restricted-syntax': constructRestrictedSyntaxRule({ restrictions: [TypeOnlyImport] }),
}
```

`larder/no-runtime-type-only-import` is one such rule. It reports every reach for
`@larder/lib/types` that survives compilation (a value import, an inline `type` specifier under
`verbatimModuleSyntax`, a side-effect import, a value re-export, a namespace re-export and a dynamic
import), and it takes no options, because a rule named for one constraint has nothing for a
workspace to configure. Unlike `larder/no-deprecated-imports` it implements its own check rather
than aliasing core's, since the selector is the constraint and there is no options schema to
inherit.

## Severity Is Error, Off, or the Workspace-Level Migration Constant

A rule is at `error` or it is not enabled. A warning is a standard nobody enforces: it accumulates,
it trains everyone to scroll past lint output, and error-only CI runs suppress it entirely.

**The shared configuration sets no warnings of its own: every rule it enables by name is an error.**
A spread preset can ship one, and the module that spreads it overrides it: `configs/base/react.mjs`
takes `eslint-plugin-testing-library`'s `flat/react` rules for test files, whose preset carries
`testing-library/no-debugging-utils` at `warn`, and sets that rule to `error` beside the spread. The
single exception to the binary that is recorded by decision is `GrandfatherRuleSeverity`, exported
from `@tooling/eslint/constants`, and it appears only in **workspace** configs. A shared-level
warning would make every workspace (including every future one) inherit a softened rule to pay for
violations that live in only some of them, and the migration would grow with the repository instead
of shrinking. Grandfathering at the workspace keeps the debt where the debt is: a new workspace
starts against the full error-level configuration with nothing to burn down.

A workspace earns the constant for a rule only when all three hold:

1. **Measured, not assumed**: after the auto-fix pass, that workspace still violates the rule. The
   violation list comes from running the linter, never from expecting trouble. The command
   `yarn eslint:rule-census <rule id>` measures one rule across every workspace and prints each
   workspace's findings at `error` and at `warn`.
2. **No fixer resolves it**: an auto-fixable rule is never grandfathered, because the auto-fix pass
   clears it mechanically.
3. **No count is recorded beside the entry**: a number in the comment is wrong the first time anyone
   fixes or adds a violation, and nothing reports that it has drifted. Run the linter for the
   current figure; a search for `withGrandfatheredRules` finds the entries, and the linter says how
   large each one is.

```js
// <workspace>/eslint.config.mjs: grandfathering measured, unfixable violations locally.
import config from '@tooling/eslint';
import { withGrandfatheredRules } from '@tooling/eslint/rules';

export default withGrandfatheredRules(config, ['@typescript-eslint/no-unsafe-assignment']);
```

`withGrandfatheredRules` is a transform, not an appended config entry, and the difference is
load-bearing: an appended severity-only entry would re-enable each rule everywhere it matches,
silently overriding any earlier scoped `off` (the config-file default-export exemption, the
test-only relaxations) because flat config resolves last-wins per file. The transform demotes each
listed rule to the migration severity only where the composition already enables it, with options
preserved and scoped disables untouched.

The migration surface stays one query at each altitude:

```bash
# Which workspaces carry migration debt.
git grep -l 'withGrandfatheredRules' -- '*eslint.config.mjs'
# Where one rule is grandfathered.
git grep -n "'@typescript-eslint/no-unsafe-assignment'," -- '*eslint.config.mjs'
```

A bare `'warn'` anywhere in any configuration is a policy violation by definition: the rule either
deserves `error`, or the constant plus a comment recording what remains, or `off` with its reasoning
recorded where it sits. Every use of the constant is temporary scaffolding; a rule that lives there
indefinitely is a failed adoption rather than a steady state.

A change that clears a workspace's last violation of a grandfathered rule therefore removes that
rule from the workspace's list in the same change, without asking. The entry exists only to carry a
measured backlog, so once the backlog is gone the entry demotes the rule for nothing, and every new
violation in that workspace lands as a warning, which CI fails only on the lines a pull request
changed. Left for a later change, the entry stays until someone notices it, and the backlog it was
meant to burn down grows back under it.

### An Intentional `off` Is Scoped and Says Why

Every rule starts at `error`, in a new workspace as much as in the shared configuration. A workspace
is not created with a list of rules softened until the code catches up: it is created clean, because
it has no code yet to violate anything.

The exception is a rule that is wrong for a kind of file rather than inconvenient for it, and
`no-console` in a service's seed scripts is the standing example. A script run once from a terminal
reports on its console, so the rule that sends output to the structured logger has nothing to say
there. A service's own configuration turns it off for its `src/seed/`, with the comment above the
entry carrying the reason:

```js
// Correct, in a service's own eslint.config.mjs: scoped by `files` to its seed scripts, so the rule
// still binds everything else, and justified where it sits.
{
  files: ['src/seed/*.ts'],
  rules: {
    'no-console': 'off',
  },
}
```

```js
// Disallowed: unscoped, so it retires the rule for the whole workspace, and unexplained, so nobody
// can tell a decision from a shortcut.
{ rules: { 'no-console': 'off' } }
```

Three things make an `off` intentional rather than convenient: it is scoped by `files` to where the
rule does not apply, it carries a comment stating why the rule does not apply there, and the reason
is about the files rather than about the effort of complying. "There are forty violations" is a
reason to grandfather, never a reason to turn a rule off.

### An Inline Disable Is Never How New Code Passes

Disabling a rule inline, with an `eslint-disable` directive in a source file, is governed separately
from the severity policy, by the code-quality [ESLint](../../code-quality/guardrails/eslint.md)
page, and it is rare. It is never reached for to make new code pass. A directive admitted at all
answers a report that is a false positive, or code that has no other form; a directive written so
that new code passes is neither, but the conforming form left unwritten while its author was still
free to write it. It silences a true report on exactly the line the rule was meant for, and the
grandfathering criteria give it no cover, because a grandfathered rule never makes the rule optional
for code being written now.

```typescript
const DefaultRoomName = 'lobby';
const params = new URLSearchParams(window.location.search);

// Correct: the new line handles the missing parameter, so the rule has nothing to report.
const roomName = params.get('room') ?? DefaultRoomName;

// Disallowed: the directive exists so the new line passes, and the assertion it keeps lets a `null`
// through typed as a string.
/* eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- the room is always set. */
const roomName = params.get('room')!;
```

### A Local File's Findings Are Reported as Warnings

A local file is per-machine work: one whose name, or the name of a directory above it, holds
`.local.` or ends in `.local`, or that sits under a directory named `local`. It is on no branch, so
nothing found in it can fail a pull request, and the lint commands already keep its findings out of
their exit status. The editor and a direct ESLint run are the two ways of running ESLint that no
command wraps, and without help from the configuration they mark a local file's findings as errors a
developer has no reason to act on.

`configs/base/local-files.mjs` closes that gap without touching a severity. It sits last in the base
composition and gives the files `LocalFilePatterns` matches a processor that reports every error a
rule raises as a warning, while a file that could not be parsed stays at `error`:

```js
// Correct, in configs/base/local-files.mjs: the findings are lowered for the local files alone,
// whatever rules apply to them.
{ files: [...LocalFilePatterns], processor: warningProcessor() }
```

Lowering findings rather than rules is the point. Flat config has no way to say "every rule, one
level lower", and naming each rule at `warn` for the local files would also switch on, for a kind of
file, a rule another entry had turned off there:

```js
// Disallowed: a rule lowered by name for the local files, which also turns the rule on for a kind
// of file that had it off.
{ files: [...LocalFilePatterns], rules: { 'no-var': 'warn' } }
```

So the severity policy still holds whole: every rule the shared configuration enables is an error,
and a local file's warning is neither a softened rule nor a grandfathered one. The patterns match
the marker alone, qualified with the extensions the composition lints, because a `files` pattern
makes every file it matches lintable and a bare `*.local.*` would hand ESLint a
`.prettierignore.local` to parse; the processor then asks git whether the file is ignored before
lowering anything, so a tracked file carrying the marker keeps its errors. A file takes the last
processor that matches it, so the entry sits after the JSON module's and wraps the JSON files' own
processor rather than replacing it.

## The Script Surface

Every workspace exposes the same vocabulary, so a command learned in one workspace works in all of
them. `lint`-prefixed scripts are composite checks and `eslint`-prefixed ones are the raw tool, and
each workspace carries the same set. `lint` runs `eslint` then the Prettier check, and `format` runs
`prettier:format` then `eslint:format`. The catalogue of every script, with what each runs, is
[Monorepo → Workspace Scripts](../../../reference/monorepo/structure/scripts.md).

A script ending in `:changed` covers the branch's changed files, and the same name without the
suffix covers every file in the workspace, whatever git makes of it. The full-scope ESLint scripts
run `eslint-all` and the changed-scope ones `eslint-changed`. A full-scope run prints a local file's
findings under a heading of their own and leaves them out of the exit status, and a changed-scope
run never lists a local file, because git's list of untracked files leaves out every file git
ignores.

The root splits the vocabulary by scope. The `eslint:root*` scripts (and the `lint:root` /
`lint:root:errors` composites, whose two halves CI's `static` job runs as separate steps) cover only
the non-workspace content the root config owns; the bare names mean the whole repository (the root
scope plus a `yarn workspaces foreach` fan-out), so `yarn eslint` or `yarn lint` from the root
covers everything, and the bare `yarn prettier` still checks every file in one root pass.

`eslint:format:fast` exists for one scenario: rapid mechanical cleanup of a large or generated
changeset. It runs `eslint.config.format.mjs`, a projection derived mechanically from the
workspace's real config (never hand-maintained), and it never substitutes for the full lint anywhere
that verifies: not in the check runner's passes at `Stop` and at a commit, and never in CI. The
projection keeps every rule the real config explicitly disables, so the fast pass can never fix
under a rule the full lint has turned off. Passing `--type-aware` (a wrapper-only flag, e.g.
`yarn eslint:format:fast --type-aware`) opts the run into additionally retaining the auto-fixable
rules that require type information. The run is substantially slower, since it builds the type
program, but still limited to what a fixer can resolve.

The file is the same in every workspace, which is what "never hand-maintained" means in practice. It
imports the workspace's real config and passes it through `toFormatOnlyConfig`, so a rule added to
or removed from `eslint.config.mjs` reaches the fast pass with no second edit:

```js
// Correct: <workspace>/eslint.config.format.mjs, identical in every workspace.
import { toFormatOnlyConfig } from '@tooling/eslint/dev';

import config from './eslint.config.mjs';

export default toFormatOnlyConfig(config, {
  includeTypeAware: process.env.ESLINT_FORMAT_TYPE_AWARE === '1',
});
```

```js
// Disallowed: a second rule list. It drifts from eslint.config.mjs the first time either changes,
// and the fast pass then fixes under rules the full lint does not run.
export default [{ rules: { 'perfectionist/sort-imports': 'error' } }];
```

`ESLINT_FORMAT_TYPE_AWARE` is set by the `eslint-progress` wrapper when it is given `--type-aware`,
so the flag reaches the config without the config reading the command line.

`yarn workspaces:check` holds every workspace's `eslint.config.format.mjs` to the correct form, byte
for byte. A doc block on the call is the variation most likely to creep in: the same paragraph about
the projection in every workspace's copy says nothing a reader of `toFormatOnlyConfig` does not
already have, and has to be edited in every workspace whenever the projection changes. Nothing is
written beside the call, so the file has nothing in it that can drift.

## Editor Integration

VS Code is configured in the committed `.vscode/settings.json`: ESLint fixes apply on save through
`source.fixAll.eslint` (one fix pipeline: the same fixes the CLI applies, Prettier's layout pass
included), Prettier stays the default formatter for the non-code files ESLint ignores, and
`eslint.workingDirectories` in `auto` mode resolves each file against its own workspace's config and
type program, so in-editor results match the per-workspace CLI runs exactly.

JetBrains IDEs are not configured in-repo (`.idea/` is gitignored). Enable **Languages & Frameworks
→ JavaScript → Code Quality Tools → ESLint → Automatic ESLint configuration**, which picks up the
per-workspace flat configs the same way, and check **Run eslint --fix on save** to match the VS Code
behavior.

## Deferred Rules

Rules judged useful but blocked from adoption (a misbehaving fixer, an adoption cost owned by other
work, an undecided boundary) live in the running catalog at
`docs/wiki/reference/workflows/eslint/eslint-deferred-rules.md`, each with its purpose and the
condition that unblocks it. Warn severity is not a deferral mechanism: warn rules still autofix, so
a rule is on at error, off with a catalog entry, or off as a recorded rejection.

## Version Constraints Worth Knowing

`eslint-plugin-react` declares no ESLint 10 support and partially breaks against it, calling context
APIs ESLint 10 removed. Three consequences are encoded in `configs/base/react.mjs` and the two
overlays, and none should be undone without re-testing against the pinned versions:

1. `settings.react.version` is pinned rather than `'detect'`, because the detection path calls
   `context.getFilename()` and throws on the first component rule to load.
2. `react/forward-ref-uses-ref` is absent. `@eslint-react/no-forward-ref` covers it more strongly.
3. `react/jsx-filename-extension` is absent. The compiler already rejects JSX in a `.ts` file.

New React rules come only from `@eslint-react`, never from the legacy plugin, and a legacy rule is
switched off in the same change that enables its modern equivalent.

`eslint-plugin-jsx-a11y` also declares no ESLint 10 support (`peer eslint ^3–^9`) but works in
practice, and npm hard-fails that peer resolution where yarn only warns.

### Re-Verifying Plugin Compatibility

A plugin's declared peer range predicts neither a break against ESLint 10 nor a working pairing:
`eslint-plugin-react` and `eslint-plugin-jsx-a11y` both declare no ESLint 10 support, and only the
first breaks. So the check is empirical: a scratch project outside the repo,
`npm install --legacy-peer-deps` of eslint plus every plugin at the pinned versions, then drive the
composed config through the ESLint Node API against a real file on disk with a real tsconfig.
`lintText` with a virtual path fails at `projectService` before any rule loads, which masks every
rule crash. Enable suspect rules one at a time to isolate a failure. Re-run the check on any ESLint
minor bump, since two plugins are running outside their declared support.

## A Rule Runs at the Tier Its Timing Allows, and a Fixable Violation Is Left to the Fixer

The question a trigger asks is not whether a rule can be fixed but when acting on it is safe and
worth the cost, and three triggers exist in an agent session with three different answers. After an
edit, on the one file, only a guardrail rule may run (one that judges what was written, such as a
sorter, `import-x/order`, `@stylistic/max-len` or `prettier/prettier`), because a rule that judges
what has not been written yet (`no-unused-vars`, `prefer-const`) flags the import added now and used
in the next edit. The default schedule runs only Prettier at that trigger, so those guardrail rules
reach it only on a machine whose own `checks.config.local.mts` turns ESLint on after an edit. At
`Stop`, over the changed set, every rule that runs without a type program may run, because the
sequence is finished and its silence means something. On request, through `eslint:changed` and in
CI, everything runs, the type-aware rules included.

`tooling/eslint/src/agents/rule-scope.mts` is where the timing is decided, and it names only the
exceptions: the guardrail rules promoted to the `edit-safe` tier and the posture each takes there. A
sorter that runs after an edit reports and is fixed at `Stop`, because its fix moves lines the next
edit into the same file was written against; Prettier's rewrite is statement-local and is fixed on
the spot. Every other rule is derived from its metadata, program-free at `Stop` and type-aware on
request. Program-free at `Stop` and type-aware on request are the safe tiers, so a newly enabled
rule needs no entry and lands where it can do no harm. The derivation and its tests are on
[the eslint workspace page](../../../reference/workspaces/tooling/eslint/index.md).

Two things follow for the writer. Which rules are left to the fixer is
[Write Scope](../../write-scope.md), and reasoning about one while writing spends context the fixer
makes free. And a type-aware fix is a request, never a `Stop`: the type-aware rules that have a
fixer, such as `@typescript-eslint/dot-notation`, ride through `eslint:changed`, because building
the program is the cost the automatic tiers exist to avoid, paid per workspace and again for every
workspace a changed set touches. The
[On Request table](../../../reference/ai/rule-scope.md#on-request) lists them. The schedule the
runner reads is [Check Schedule](../../../reference/workflows/checks/schedule/index.md), and what
each invocation costs is
[Check Schedule Trade-Offs](../../../reference/workflows/checks/schedule/tradeoffs.md).

## Lint the Files You Changed, Never the Whole Workspace

The bare `eslint` script builds a type-aware program over everything the workspace owns before it
reports a single finding. On this repo that is minutes of wall-clock with no output at all, a delay
indistinguishable from a hung process. The narrow paths that cost less, the denial of the full-scope
scripts and the lint a branch that moved a root lint input runs are
[Verification Commands](../../workflow/verification-commands.md).

`eslint:cached` earns its keep only once the shared config is stable: ESLint drops the whole cache
when the configuration changes, so on a branch that edits `tooling/eslint` it degrades to a full run
every time. `eslint:changed` and the MCP tool narrow by file set instead of by staleness, so neither
has that failure mode.

The full-scope scripts are the check-shaped family (`lint` and `eslint` with their `:errors` and
`:root` variants), the fix-shaped family (`format`, `eslint:format`, `eslint:root:format`) and the
`yarn workspaces foreach` fan-out. They exist for CI and for a deliberate human run, not for the
iteration loop. Reach for one only when the whole-repo answer is the thing actually being asked for.

`tooling/agents/src/guards/hooks/prefer-narrow-lint/hook.mts` enforces the narrow paths in agent
sessions: it denies the full-scope forms and names the narrow replacement in the denial. Appending
`# full-lint-ok` to the command downgrades that denial to a human approval prompt, which is correct
only when the whole-workspace run is what was actually requested.

## Related Pages

- [Prettier](./prettier.md) holds the root-only formatting config that ESLint's layout pass
  consumes.
- [Monorepo → Workspace Scripts](../../../reference/monorepo/structure/scripts.md) holds the full
  script surface, and why Prettier runs as one root pass while ESLint runs per workspace.
- [`tooling/eslint/README.md`](../../../../../tooling/eslint/README.md) holds the export surface.
