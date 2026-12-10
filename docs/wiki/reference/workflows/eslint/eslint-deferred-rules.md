# ESLint: Deferred Rules

This page lists the rules judged **useful but not currently enableable**, each with its purpose,
what blocks adoption, and the concrete condition that unblocks it. An entry on this page is a
deferral, not a rejection: when a blocker clears, the rule is re-proposed rather than rediscovered.

The list exists because warn severity is not a deferral mechanism in this configuration. The fix
pipeline runs on save, on staged files and in sweeps, and **warn-severity rules still autofix**, so
a rule whose fixer misbehaves cannot be parked at warn. A rule therefore has three honest states: on
at error, off with an entry on this page, or off as a recorded rejection in the config comment.
Re-enabling a deferred rule changes its severity, so it is presented with its evidence and confirmed
before it reaches a commit, as every severity change is.

The rules turned off as **rejections**, because they are superseded, owned by Prettier or off by a
register decision, are not listed on this page. Their reasoning lives in the config comment beside
each `'off'`, and in [Practices → ESLint](../../../practices/monorepo/guardrails/eslint.md). Three
perfectionist rules are off and not listed here either: `perfectionist/sort-maps`,
`perfectionist/sort-modules` and `perfectionist/sort-sets`, whose sorting changes behavior. The
JSDoc block of `tooling/eslint/src/configs/base/perfectionist.mjs` gives each one's reason, beside
the `recommended-natural` preset spread that would otherwise enable it.

## Typed Mocks

Two rules would type the suites' mocks against the modules they stand in for, and both wait on the
same sweep of the suites' factories.

### [`vitest/prefer-import-in-mock`](https://github.com/vitest-dev/eslint-plugin-vitest/blob/main/docs/rules/prefer-import-in-mock.md)

`tooling/eslint/src/configs/base/vitest.mjs` turns the rule off for every spec and setup file:

- **Purpose**: the typed `vi.mock(import('x'), factory)` form checks a factory against the real
  module, so mock drift becomes a compile error instead of a silently wrong double
- **Blocker**: the suites' intentionally loose factories, across well over a hundred files, fail the
  typed overload
- **Unblocked by**: a sweep typing the suites' factories against the modules they stand in for

### [`vitest/require-mock-type-parameters`](https://github.com/vitest-dev/eslint-plugin-vitest/blob/main/docs/rules/require-mock-type-parameters.md)

`tooling/eslint/src/configs/base/vitest.mjs` turns the rule off for every spec and setup file,
together with `vitest/prefer-vi-mocked`:

- **Purpose**: typed mocks turn mock drift into compile errors, through typed `vi.fn` generics from
  this rule and the typed `vi.mocked()` accessor from `vitest/prefer-vi-mocked`
- **Blocker**: the same blocker as the typed `vi.mock` form, since the fixes type the mock while the
  factories stay loose, which turned the typecheck red with 96 `tsc` errors in the api
- **Unblocked by**: the same sweep of the suites' factories

## Assertion Semantics

Four rules would sharpen what an assertion checks, and each one's fixer rewrites assertions into a
form that fails or no longer means what the author wrote.

### [`vitest/prefer-strict-boolean-matchers`](https://github.com/vitest-dev/eslint-plugin-vitest/blob/main/docs/rules/prefer-strict-boolean-matchers.md)

`tooling/eslint/src/configs/base/vitest.mjs` turns the rule off for every spec and setup file:

- **Purpose**: `toBe(true/false)` asserts actual booleans, where `toBeTruthy()` passes for any
  truthy value
- **Blocker**: the fix blindly converts element-presence idioms
  (`expect(getByText(...)).toBeTruthy()`) into `toBe(true)`, which can never pass
- **Unblocked by**: element-presence assertions migrating to `toBeInTheDocument()`, leaving only
  genuine boolean sites

### [`vitest/prefer-called-with`](https://github.com/vitest-dev/eslint-plugin-vitest/blob/main/docs/rules/prefer-called-with.md)

`tooling/eslint/src/configs/base/vitest.mjs` turns the rule off for every spec and setup file:

- **Purpose**: an assertion checks the arguments a spy received, not merely that it was called,
  because a call-count-only assertion passes even when the code hands the collaborator the wrong
  data
- **Blocker**: the fix inverts the assertion. `toHaveBeenCalled()` becomes `toHaveBeenCalledWith()`
  and `toHaveBeenCalledOnce()` becomes `toHaveBeenCalledExactlyOnceWith()`, both with **no
  arguments**, which asserts a zero-argument call, so every spy that receives arguments fails. The
  fix produced 67 failures across scanner, kitchen, cookbook and ui/base.
- **Unblocked by**: a fixer that carries the observed arguments over, or a hand pass supplying real
  expected arguments per call site

### [`vitest/prefer-expect-resolves`](https://github.com/vitest-dev/eslint-plugin-vitest/blob/main/docs/rules/prefer-expect-resolves.md)

`tooling/eslint/src/configs/base/vitest.mjs` turns the rule off for every spec and setup file:

- **Purpose**: `await expect(p).resolves.toBe(x)` fails with a clear message when the promise
  rejects, where `expect(await p)` surfaces the rejection as an unhandled test error instead
- **Blocker**: the fix assumes the awaited expression is a promise. Awaiting a synchronous value is
  legal and common (a factory returning `Stripe | null`, a helper that is only sometimes async), and
  `.resolves` against one fails outright with `received value must be a promise`. The fix rewrites
  hundreds of assertions across dozens of files.
- **Unblocked by**: a type-aware implementation that only rewrites when the awaited expression
  really is a `Promise`

### [`testing-library/prefer-presence-queries`](https://github.com/testing-library/eslint-plugin-testing-library/blob/main/docs/rules/prefer-presence-queries.md)

`tooling/eslint/src/configs/base/react.mjs` turns the rule off for every spec file:

- **Purpose**: the query matches the assertion (`getBy*` for presence, `queryBy*` for absence), so
  failures read correctly
- **Blocker**: the fix misreads chained assertions.
  `expect(getBy(...).getAttribute(...)).toBeNull()` asserts the element PRESENT, but the fix
  converts it to `queryBy`, making the chain possibly null, and the rule re-fires on every `--fix`.
- **Unblocked by**: an upstream fix for the chained-assertion false positive

## Mock Construction and Ordering

Three rules govern how a spec builds its mocks and where its imports sit, and each one's fix either
changes when the mock's code runs or emits code that does not parse.

### [`vitest/prefer-spy-on`](https://github.com/vitest-dev/eslint-plugin-vitest/blob/main/docs/rules/prefer-spy-on.md)

`tooling/eslint/src/configs/base/vitest.mjs` turns the rule off for every spec and setup file:

- **Purpose**: `vi.spyOn(obj, 'm')` is restorable and scoped, where direct assignment of a mock is
  neither
- **Blocker**: the fixer emits invalid syntax on property-assignment mocks, turning
  `(window as T).X = vi.fn(...)` into unbalanced parentheses
- **Unblocked by**: an upstream fixer fix, verified against the re-verification harness in
  [Practices → ESLint](../../../practices/monorepo/guardrails/eslint.md)

### [`vitest/prefer-mock-return-shorthand`](https://github.com/vitest-dev/eslint-plugin-vitest/blob/main/docs/rules/prefer-mock-return-shorthand.md)

`tooling/eslint/src/configs/base/vitest.mjs` turns the rule off for every spec and setup file:

- **Purpose**: `mockReturnValue(x)` states a constant return directly, where a callback implies
  per-call logic that is not there
- **Blocker**: the fix changes **when and how often** the value is built, turning the lazy
  `mockImplementation(() => X)` into the eager `mockReturnValue(X)`. Inside a `vi.mock` factory, the
  eager form constructs `X` during module import, before the binding it names initializes;
  everywhere else, it hands every call one shared instance where each previously got its own. The
  fix makes about a hundred rewrites, spread across nearly as many files.
- **Unblocked by**: a fix restricted to callbacks whose body is a literal with no identifier
  references. The sibling `vitest/prefer-mock-promise-shorthand` is unaffected and stays on.

### [`import-x/first`](https://github.com/un-ts/eslint-plugin-import-x/blob/master/docs/rules/first.md): **in test files only** (on everywhere else)

`tooling/eslint/src/configs/base/import.mjs` sets the rule to error everywhere and turns it off for
every spec and setup file:

- **Purpose**: imports come before other statements, so a module's dependencies are all readable in
  one block at the top
- **Blocker**: Vitest hoists `vi.mock` above the imports but **not** the `const mock*` bindings
  those factories close over, so a spec has to declare its mocks before importing the module under
  test. The fix hoisting the import broke 31 suites across api and adapters with
  `Cannot access 'mockX' before initialization`.
- **Unblocked by**: a runner that hoists the mock bindings too, or a repository-wide move to
  factories that close over nothing, which is the direction typing the suites' factories takes

## Type-Import Consistency

Three rules have an opinion on how a type-only binding is imported, and they are configured together
because two rules that disagree fix the same line in opposite directions.

### The Type-Only Import Form: **to investigate**

This entry covers every rule with an opinion on whether a type-only binding is imported as
`import type { X } from 'm'` or as `import { type X } from 'm'`:

- [`import-x/consistent-type-specifier-style`](https://github.com/un-ts/eslint-plugin-import-x/blob/master/docs/rules/consistent-type-specifier-style.md)
- The `prefer-inline` option of
  [`import-x/no-duplicates`](https://github.com/un-ts/eslint-plugin-import-x/blob/master/docs/rules/no-duplicates.md)
- [`@typescript-eslint/consistent-type-imports`](https://typescript-eslint.io/rules/consistent-type-imports/)

The three exist so that one consistent form holds for type-only imports, and a reader can tell at a
glance which bindings survive compilation.

#### The Configured Type-Import Form

`consistent-type-specifier-style` is `'prefer-top-level'`, `consistent-type-imports` uses
`fixStyle: 'separate-type-imports'`, and `no-duplicates` sets `'prefer-inline': false`. All three
must agree: the first two mandate the top-level form, and `no-duplicates` with
`'prefer-inline': true` merges the split statements straight back into the inline form, leaving two
rules fixing the same line in opposite directions forever.

#### Why the Top-Level Form Is Configured

The two forms are **not equivalent at runtime**. A bundler erases `import type { X } from 'm'`
entirely, but for `import { type X } from 'm'` it drops only the specifier and keeps a bare
side-effect import of `m`, which fails outright when `m` has no runtime existence. React Router's
generated `./+types/*` modules are exactly that, and the inline form broke 9 route modules across
both web workspaces.

#### What the Type-Import Investigation Weighs

The open question is whether the rule set can express the sharper property directly: **a binding
used only as a type must be imported only as a type**, without the collateral of forcing a second
import statement for every module that exports both a value and a type.

The property already holds for one module. `larder/no-runtime-type-only-import`, at error in
`tooling/eslint/src/configs/base/core.mjs`, reports every reach for the one type-only subpath it
names, which no workspace here publishes, that survives compilation: a value import, the inline
`import { type X }` form, a value re-export and a dynamic import. That subpath publishes types and
no JavaScript, so a reach left in the emit fails to resolve at runtime, and the inline form is one
because `verbatimModuleSyntax` keeps a bare import of the subpath once its specifier list is erased.
The candidates to weigh for every other module are these three:

- Extending `verbatimModuleSyntax`, which `tooling/tsconfig/src/tsconfig.react-app.json` alone sets
  among the shared tsconfigs, to the others, which makes the compiler rather than the linter the
  authority
- The `disallowTypeAnnotations` option of `consistent-type-imports`
- Turning `no-duplicates` off entirely once the type and value imports of a module are deliberately
  two statements

#### The API Workspace's Type-Import Exception

`@typescript-eslint/consistent-type-imports` is separately off **across `services/api`'s decorated
surface**, and stays enforced on that workspace's scripts, as the rule's entry under
[Type Assertions and Decorator Metadata](#type-assertions-and-decorator-metadata) records. Any
change to the type-import form has to be re-checked against that exception.

## Type Assertions and Decorator Metadata

Two TypeScript rules wait on one unexplained divergence: the lint program's type judgment differs
from `tsc`'s, and each rule's fixer acts on the lint program's judgment.

### [`@typescript-eslint/no-unnecessary-type-assertion`](https://typescript-eslint.io/rules/no-unnecessary-type-assertion/)

`tooling/eslint/src/configs/base/typescript.mjs` turns the rule off everywhere:

- **Purpose**: the rule removes `as T` casts that provably do nothing, so every surviving cast
  carries meaning
- **Blocker**: the blocker has to be resolved rather than merely recorded. The fixer deleted 46+
  load-bearing casts (`as HTMLButtonElement` on testing-library queries,
  `import.meta.glob(...) as Record<...>`), because its type judgment diverged from `tsc`'s, and the
  mechanism is not yet established. The suspected cause is a program or lib skew between the lint
  program and the check program.
- **Unblocked by**: the divergence being root-caused and fixed

### [`@typescript-eslint/consistent-type-imports`](https://typescript-eslint.io/rules/consistent-type-imports/): **off across `services/api`'s decorated surface** (on everywhere else but spec files)

`services/api/eslint.config.mjs` turns the rule off across the decorated surface. The exception is
an `ignores` list on the rule's own entry rather than a workspace-wide `'off'`, so `scripts/**`,
which injects nothing through a constructor, keeps the rule at error. The suites are already exempt
through the base's Vitest module, which sets the rule off for every spec and setup file.

The deferral on the decorated surface rests on one blocker:

- **Purpose**: one import form holds for types
- **Blocker**: the fix converted constructor-injected classes to `import type`, erasing the
  `emitDecoratorMetadata` output that Nest's dependency injection reads, and 1,155 tests failed. The
  rule's decorator-metadata detection fails against this toolchain, the same unresolved divergence
  as `@typescript-eslint/no-unnecessary-type-assertion`. Nothing under `scripts/` injects through a
  constructor, which is why the rule survives there rather than being turned off for the whole
  workspace.
- **Unblocked by**: the detection divergence being root-caused, after which the rule is re-enabled
  across the api's decorated surface too

## Workspace Boundaries

One rule would hold the boundary between workspaces at the import path, and it waits on a decision
about how `@ui/base` is consumed.

### [`import-x/no-relative-packages`](https://github.com/un-ts/eslint-plugin-import-x/blob/master/docs/rules/no-relative-packages.md)

`tooling/eslint/src/configs/base/import.mjs` turns the rule off everywhere:

- **Purpose**: the rule allows no `../../other-package/src` reach, so a dependency goes through the
  package name, declared and visible
- **Blocker**: the violations are real, but the fix rewrites reaches into `@ui/base/src/...`
  specifiers the exports map cannot resolve. `@ui/base` is consumed as source, so the boundary
  itself is undecided.
- **Unblocked by**: a boundary design that encodes the layering and domain-internal boundaries.
  Either the exports map exposes the entry points or the source reaches are sanctioned, and the rule
  is then re-enabled.

`larder/no-relative-workspace-crossing`, at error in `tooling/eslint/src/configs/base/core.mjs`,
already reports part of what the rule would. It refuses a relative specifier that leaves a tooling
package or reaches into one, a relative path from a file outside every workspace into a workspace,
and a relative path into `.claude/` or `.github/` from anywhere but the root's own `.claude/` files.
A relative path between two workspaces that are neither tooling, such as a reach into
`ui/base/src/`, is the part neither rule reports today.

## Test Titles

One rule would hold the case of a test title's first character.

### [`vitest/prefer-lowercase-title`](https://github.com/vitest-dev/eslint-plugin-vitest/blob/main/docs/rules/prefer-lowercase-title.md)

`tooling/eslint/src/configs/base/vitest.mjs` turns the rule off for every spec and setup file:

- **Purpose**: test titles read as sentences, so a capitalized opener is prose noise rather than
  meaning
- **Blocker**: the fix lowercases the title's first character unconditionally, corrupting any title
  that opens with an identifier, such as `'sIGTERMs'`, `'rESOURCE_ROLE_KEY'`, `'hTML-escapes'`,
  `'tOTAL_MINUTES'` (74 titles across 38 files in six workspaces). `allowedPrefixes` cannot be made
  complete, since the set is every identifier a test may open with, and the damage reaches nested
  describes, so `ignoreTopLevelDescribe` does not contain it either.
- **Unblocked by**: a fixer that skips titles whose first word is an identifier (all-caps,
  snake_case or camelCase), rather than one driven by a prefix allowlist
