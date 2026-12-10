---
description: 'The ESLint disable discipline: narrowest possible scope, always justified'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'tool'
    by: ['reportUnusedDisableDirectives']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['build.guardrails']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/guardrails/eslint.md -->

# ESLint

<!-- illustrative-paths: packages/common/adapters/src/http/pooled-fetch.ts -->

Disabling a rule is a last resort. Every rule is `Never` by default, and only the rules catalogued
below may be disabled at all.

## What This Rule Governs, and What It Does Not

- This rule governs when a rule may be turned off for particular code, by an inline directive or by
  a config-level exemption, and how each is written. The page
  `docs/wiki/practices/monorepo/guardrails/eslint.md` governs how the configuration is composed,
  which module owns which rule, how severity is decided and which lint script to run.
- The config governing a file is authoritative over this page, and a disagreement is a defect here.
  Naming a rule below does not enable it: a directive against a rule the governing config does not
  turn on is dead code.
- **Never hand-format around ESLint or Prettier.**
- **When a rule or a formatting decision is wrong, change the shared configuration rather than
  working around it at the call site.**
- When the linter runs is `docs/wiki/practices/workflow/verification-commands.md`.

## A Grandfathered Rule Is Not Optional

- The shared configuration sets no warnings of its own: every rule it enables by name is an `error`.
- The single sanctioned `warn` is `GrandfatherRuleSeverity`, applied in a **workspace** config
  through the `withGrandfatheredRules` transform to hold a pre-existing backlog off CI while it is
  worked down.
- One warning arrives through a preset the configuration spreads, and the module that spreads it
  raises it: `tooling/eslint/src/configs/base/react.mjs` sets `testing-library/no-debugging-utils`,
  which `eslint-plugin-testing-library`'s `flat/react` preset carries at `warn`, to `error`.
- **New and modified code satisfies a grandfathered rule as though it were an error.**
- **Every use is temporary.** A rule that sits grandfathered indefinitely is a failed adoption, not
  a standing exemption.
- **Never resolve a grandfathered rule by disabling it, by setting it to `off`, or by writing the
  violating form and leaving it.**

### A Warning Is Never Suppressed

- **Everything the bar below demands of an error it demands of a warning.**
- **If the code can be written so that it works, does the same thing and does not violate the rule,
  it is written that way.**
- **"Only a warning" is never a reason for a directive.**
- **Leave an out-of-scope warning reported.** Where a rule fires on pre-existing code the current
  task is not there to fix, and the violation predates the rule and is not grandfathered, the report
  stays and no directive is written to quiet it.
- **Cite every rule at `error`, in every document, including one sitting at
  `GrandfatherRuleSeverity`.**
- **State the requirement and name the rule at `error`; the grandfathering is recorded in the
  workspace config, never in prose.**

## The Bar for a Disable

- **A disable meets the bar `docs/wiki/practices/code-quality/guardrails/escape-hatches.md` sets for
  every escape.**
- **If the violation can be resolved by writing the code differently, write it differently; never
  disable a rule merely to silence it.**
- **A directive meets the bar when the constraint is real and external to the code's shape.** The
  seed below runs outside the Nest application context, so no structured logger exists to route the
  line through, and the script's own progress report is its interface:

```typescript
// Correct: the constraint is external to the code's shape, and the directive names it.
/* eslint-disable-next-line no-console -- the seed runs outside the application context, so no
   logger is constructed to route this through. */
console.log(`Seeded ${larder.length} larder.`);
```

- **A directive fails the bar when it hides a defect the code could fix.** Coercing an `any` to a
  string with `String(...)` is the recurring case: the rule is reporting correctly.

```typescript
// Disallowed: the directive silences a true report. `String(...)` accepts anything, so the coercion
// succeeds on an object as '[object Object]' and the defect ships.
// eslint-disable-next-line @typescript-eslint/no-unsafe-argument
const key = String(payload.itemKey);

// Correct: narrow it, so a non-string is a rejected input rather than a plausible-looking string.
if (typeof payload.itemKey !== 'string') {
  throw new TypeError(`Expected a string item key, received ${typeof payload.itemKey}.`);
}
const key = payload.itemKey;
```

- **Better still, type the payload at the boundary it enters through, which removes the coercion,
  the guard and the report together.**
- **Where the report is a warning and the repair is out of scope, the warning stays reported.**
  Coercion itself is `docs/wiki/practices/code-quality/typescript/type-coercion.md`.

## Which Rules May Be Disabled

<!-- forward-ref: #2082 — the lint rule that rejects a directive the catalog does not admit -->

- The catalog below is published as data: `@tooling/eslint/disable-catalog` exports the map and
  `disableCategoryOf`, and `tooling/docs/src/wiki/validation/validate-disable-catalog/exec.mts`
  (`@tooling/docs`'s `disable-catalog:check` script) keeps these lists and the module in step.
  Nothing yet lints a directive against the catalog.
- **Every rule is `Never` by default.**
- **A rule absent from the catalog is never disabled, in test or non-test files, under any
  circumstance; its violations are resolved by changing the code.**
- **A `Limited` rule is disabled in either test or non-test files, only when absolutely necessary,
  and a `Limited (test only)` rule is never disabled in non-test files and in test files only when
  absolutely necessary.**

<!-- disable-catalog:begin -->

**Limited**: either test or non-test files, only when absolutely necessary:

- `camelcase`
- `no-await-in-loop`
- `no-console`
- `no-restricted-imports`
- `@typescript-eslint/no-require-imports`
- `@typescript-eslint/no-unnecessary-condition`
- `react-hooks/refs`
- `react/hook-use-state`
- `@eslint-react/no-use-context`
- `import-x/order`
- `import-x/no-useless-path-segments`
- `max-lines`
- `larder/no-process-env`
- `larder/no-unknown-downcasting`
- `larder/no-finite-set-branching`
- `larder/finite-set-switch-default`

**Limited (test only)**: never in non-test files; in test files only when absolutely necessary:

- `@typescript-eslint/no-unsafe-member-access`
- `@typescript-eslint/require-await`
- `larder/no-unsafe-api-client-call`
- `larder/no-wholesale-module-mocks`

<!-- disable-catalog:end -->

- **The category controls only _where_ the bar above can be met, and never lowers it: "absolutely
  necessary" still means a genuine false positive or no other way to write the code.**
- **`camelcase`, `max-lines` and `no-await-in-loop` are `off` in
  `tooling/eslint/src/configs/base/core.mjs`, so a directive against any of them is dead code that
  itself fails as an unused directive.**
- **The three are candidates for when the rules are enabled, never permission to write a directive
  now.**
- **`@typescript-eslint/require-await` is catalogued on the same terms:
  `tooling/eslint/src/configs/base/vitest.mjs` sets it `off` for every test and setup file, so its
  test-only entry licenses nothing.**
- **`larder/no-wholesale-module-mocks` is catalogued for one context only: a spec's `vi.mock` of a
  module only the unit under test imports, whose real code must never load.** That is the exception
  `docs/wiki/practices/code-quality/testing/partial-module-mocks.md` prescribes, where spreading
  `importOriginal()` would run the module, and every other wholesale factory is converted to a
  partial mock.
- **`larder/no-unsafe-api-client-call` is catalogued for one context only: the blocks of the GraphQL
  client's own spec that test `__unsafeQuery__` and `__unsafeMutate__` themselves**, disabled with
  an `eslint-disable` and `eslint-enable` pair around those blocks and never for the whole file.
- **`@eslint-react/no-use-context` is catalogued for one context only: a `useContext` read in a
  module of `@ui/base` that the Themekit theme compiles under React 18**, disabled with one
  `eslint-disable-next-line` directive per read and never with a config-level entry, per
  `docs/wiki/practices/workspaces/ui/base/react-versions.md`.
- **Auto-fixable formatting rules, which Prettier and `--fix` resolve, are `Never`: fix the
  formatting.**
- **The one exception is `import-x/order`, disable-able in exactly two cases.**
  - **The first case is an import that must genuinely hold a position the rule would rewrite.**
  - **The second case is the disable-comment cascade, where an `eslint-disable-next-line` on an
    import (typically for `no-restricted-imports`) introduces whitespace that breaks the ordering,
    so `import-x/order` is disabled on a subsequent line.**
- **The plugin is registered as `import-x` with no legacy `import` alias, so a directive naming
  `import/order` suppresses nothing and itself fails as unused.**
- **`import-x/no-useless-path-segments` is catalogued for one context only: a module Node runs
  directly, importing a directory's `index` barrel.** Node's ESM resolver does no directory-index
  resolution, so `./thing/index.mts` is the only specifier that resolves, and the rule's auto-fix
  would break it.
- **A bundled or transpiled module has no claim on the entry: there the fix is the shorter
  specifier.**
- **`@typescript-eslint/ban-tslint-comment` is never disabled, in any file.**

### `no-console`: a More Lenient Bar

- **`no-console` is `Limited`, but may be disabled without meeting the strict "no other way" bar
  that governs the other `Limited` rules, where structured logging cannot be reached: early
  bootstrap and environment modules the logger depends on, build and seed scripts, standalone CLI
  tooling, and a workspace with no structured logger, where the line goes to the console at the
  level the surfacing table in `docs/wiki/practices/code-quality/error-handling/surfacing.md`
  gives.**

### `no-restricted-imports`: Only the Wrapper the Restriction Points At

- **The entry licenses one directive: the import, inside the wrapper, of the very thing a
  restriction routes away from.**

Four things hold wherever it is written:

- **The restriction routes rather than forbids: the banned import has a sanctioned replacement in
  this workspace.**
- **The replacement wraps the banned import rather than reimplementing it.**
- **The directive sits in that replacement, and in no other module.**
- **The restriction and the replacement are declared together, so a reader of either finds the
  other.**

```tsx
// Correct: the ban names the shared toast so every surface picks up this workspace's own placement
// and dismissal, and this module is the wrapper the ban exists to point at.
/* eslint-disable-next-line no-restricted-imports -- every other module here reaches the shared
   toast through this component, which is the restriction's whole point. */
import { Toast as SharedToast } from '@acme/notifications/toast';

export const Toast: FC<ToastProps> = ({ placement = 'inline', ...props }) => (
  <SharedToast {...props} placement={placement} />
);
```

```tsx
// Disallowed: nothing is being routed here. The module is reaching past a ban that has no
// replacement behind it, which is the case the ban was written to stop.
/* eslint-disable-next-line no-restricted-imports -- the package exports this from its root only */
import { formatDuration } from '@acme/notifications';
```

- **A directive written because the banned import is inconvenient at one call site, or because the
  replacement has not been built yet, is the restriction being defeated: import the replacement, or
  build it.**
- A directive on an import may require `import-x/order` to be disabled on a following line, the
  cascade that rule's own entry covers.

### `larder/no-process-env`: Only at the Entry Point's One Read, and at a Runtime-Name Reader

- **The entry licenses a directive on the read of `process.env` that a workspace's entry point
  initializes its environment with, per
  `docs/wiki/practices/code-quality/environment-variables.md`.**
- **The entry licenses one more directive, on the read of a variable whose name is built at runtime
  from configuration.** A declaration names every variable statically, so none can name it. The read
  sits in one small function in the workspace that needs it, and the names it builds from are
  declared and read through the environment.
- **The runtime-name directive carries a `--` reason stating that the names are built at runtime
  from configuration, so no declaration can name them.**
- **Each read is inline-disabled rather than exempted in the workspace's config, so a second read
  added to the same file still reports.**
- **A directive anywhere else is a second read of the environment around its declaration, and the
  read moves onto the declaration instead.**

### `larder/no-unknown-downcasting`: Only at the Module That Presents a Boundary

- **The entry licenses one arrangement: a boundary cast, where one library's export is presented as
  another library's type for the same runtime value, because the two packages declare incompatible
  types for it and no schema or guard can verify the difference.**
  `packages/common/adapters/src/http/pooled-fetch.ts` is such a module: it presents undici's `fetch`
  as the DOM `typeof fetch`, which ollama's SDK accepts, while undici and `lib.dom.d.ts` declare
  different `Response` types.

Four things hold wherever the directive is written:

- **The cast sits in the one module that presents the boundary, so no caller repeats it.**
- **The directive is inline at that cast, with a `--` reason naming both type packages and why
  neither can be retyped.**
- **The directive is never a config-level `off` or a `files` override, so a second cast added to the
  same file still reports.**
- **A value whose shape is checkable at runtime takes a schema or a guard instead, per
  `docs/wiki/practices/code-quality/typescript/type-coercion.md`.**
- **A cast written at a call site because the types are inconvenient there, or over a stale
  declaration, is the rule being defeated: fix the declaration, or validate the value.**

```typescript
// src/http/pooled-fetch.ts
// Correct: one directive on the one cast, and the reason names both type packages.
/* eslint-disable-next-line larder/no-unknown-downcasting -- @acme/http and lib.dom declare
   different `Response` types for the same runtime value, and both declarations ship from outside
   this repository, so neither can be retyped and no runtime check can tell them apart. */
export const pooledFetch = acmeFetch as unknown as typeof fetch;

// Disallowed: a file-wide disable, so a second cast added to this module never reports.
/* eslint-disable larder/no-unknown-downcasting -- the HTTP types differ. */
export const pooledFetch = acmeFetch as unknown as typeof fetch;
```

```typescript
// Correct: the caller takes the presented value, so it writes no cast.
const client = new LlmClient({ fetch: pooledFetch });

// Disallowed: the caller repeats the boundary because the types are inconvenient here.
/* eslint-disable-next-line larder/no-unknown-downcasting -- the client wants the DOM type. */
const client = new LlmClient({ fetch: acmeFetch as unknown as typeof fetch });
```

### `@typescript-eslint/no-unnecessary-condition`: Fix the Type, Never the Check

- **A report from this rule is almost never a false positive: when the check matters at runtime, the
  defect is in the type, and the type is what gets fixed.**
- **Disabling the rule and deleting the condition are both disallowed.**
- **A type-level way out is taken before a disable is considered.**

The type-level ways out are:

- **Index access: widen the value through the reference type.** `noUncheckedIndexedAccess` is off in
  `tooling/tsconfig/src/tsconfig.base.json`, and a workspace turns it on in its own tsconfig, so
  `rows[0]` is typed as the element type rather than `element | undefined`, and a guard on it is
  reported whenever the element type has no falsy values.

  ```typescript
  const first: (typeof rows)[number] | undefined = rows[0];
  if (first) {
    return first.id;
  }
  ```

  The full treatment is `docs/wiki/practices/code-quality/typescript/indexed-access.md`.

- **A value the type claims is always defined that arrives from an HTTP response, `JSON.parse` or a
  database query is narrowed with a type guard or a schema at the boundary.**
- **An optional chain or `??` on a non-nullable value comes out, or the type says the value can be
  absent.**
- **A comparison against a value the union does not contain means the union is missing a member or
  the comparison is dead code, and the code is edited either way.**

- **A disable is warranted only where the type cannot be corrected from inside this repository: a
  third-party declaration that overstates its guarantees, or a generic position where the checker
  resolves a type parameter more narrowly than a caller can.**
- **The explanation names which applies and why the type could not be fixed.**

### `react-hooks/refs`: Only for Cross-Module False Positives

- **Disable only a genuine false positive: the rule cannot see into another module, so it reports a
  ref, or a closure over one, handed to a function it cannot analyze, such as a third-party
  middleware that stores the ref and dereferences it later, or a local helper that gates a
  ref-capturing callback and never invokes it during render.**
- **A disable is warranted only once the ref is established not to be dereferenced until an event
  handler, effect or layout effect runs, and the explanation says where it is dereferenced.**
- **A ref that really is read during render is fixed instead, by moving the read into an effect or
  holding the value in state.**

### `react/hook-use-state`: Only for a Value Pinned on the First Render

- **Disable only for a value pinned on a component's first render and held without a setter because
  it must never change, such as a provider that keeps the first component or logger it was given so
  that an implementation declared inline does not become a new type on every render and remount
  everything beneath it.**
- **The explanation says what makes the value fixed.**
- **A value meant to follow a prop is derived during render instead.**

```tsx
// Correct: the setter is absent by design, and the explanation says why the value must not change.
const LinkProvider: FC<LinkProviderProps> = ({ children, component }) => {
  /* eslint-disable-next-line react/hook-use-state -- the value is pinned on the first render and
     has no setter by design: a new component type on a later render would remount every link
     below. */
  const [pinnedComponent] = useState(() => component);
  return <LinkContext value={pinnedComponent}>{children}</LinkContext>;
};

// Disallowed: the heading is meant to follow the prop, so the missing setter is state that should
// have been derived during render, and the directive hides it.
const Heading: FC<HeadingProps> = ({ title }) => {
  /* eslint-disable-next-line react/hook-use-state -- the setter is not needed. */
  const [heading] = useState(title);
  return <h2>{heading}</h2>;
};
```

### `@typescript-eslint/no-explicit-any`: One Inference Exception, No Directive

- **`no-explicit-any` is `Never`, and no directive against it is ever written.**
- The requirement, `unknown` with a guard, and its one inference exception, which `ignoreRestArgs`
  in `tooling/eslint/src/configs/base/typescript.mjs` exempts by configuration, are
  `docs/wiki/practices/code-quality/typescript/type-coercion.md`.

## Writing the Directive

When a disable is genuinely warranted, scope it as tightly as possible and explain it:

- **Target a single line with `eslint-disable-next-line <rule>` on its own line above the code,
  written in the `/* ... */` block form.**
- **Avoid the trailing `eslint-disable-line` form.**
- **To exempt a block, open with `eslint-disable <rule>` and add a matching `eslint-enable <rule>`
  shortly after.**
- **Never leave a block-level disable open across unrelated code.**
- **Never write a bare `eslint-disable`, which turns off every rule.**
- **Name the rule and give the reason after a `--` separator, as
  `docs/wiki/practices/code-quality/guardrails/escape-hatches.md` requires.**

  ```typescript
  /* eslint-disable-next-line no-console -- The logger is not in context during seeding. */
  ```

- **A directive that is no longer needed is a defect: `reportUnusedDisableDirectives` is `error` in
  `tooling/eslint/src/configs/base/core.mjs`, so the lint fails until the directive is deleted.**

## Reviewing a Directive a Diff Adds

A review rules on every disable directive the diff adds, by five checks in order of how much each
failure hides:

1. **The directive names a rule.**
2. **The directive is scoped to a line, or to a block that closes shortly after.**
3. **The catalog under _Which Rules May Be Disabled_ admits the rule for that file.**
4. **The code could not be written to avoid the report**, per _The Bar for a Disable_.
5. **The directive carries its reason after `--`.**

- **Rate a bare `eslint-disable` that names no rule `blocking`**: it suppresses an unbounded set of
  rules that nothing downstream reports.
- **Rate a disable that is never re-enabled `blocking`**: it keeps covering whatever moves under it,
  code nobody has written yet included.
- **Never raise a directive the diff only moved.**

## Config-Level Exemptions

A `files` or `ignores` entry in an `eslint.config.mjs` withdraws a rule for every file it matches.
Both routes, inline and config-level, are last resorts.

- **The first question is whether the rule can be satisfied: if the code can be written so that it
  works and does not violate the rule, that is what happens, and no disable of either kind is
  warranted.**
- **Finding a rule annoying, or judging it unnecessary here, is not a reason: it is an argument for
  changing the rule's configuration, made once and deliberately.**
- **The test is systemic need, not violation count.**
- **A config-level entry is correct only where every file it matches violates the rule for one
  structural reason that is a property of the target itself, not of the code someone wrote there.**
  A service's `src/seed/` and `no-console` is the shape: those modules run once from a terminal,
  outside any logger.

  ```js
  // Correct: the reason is a property of the directory. Every file in it runs once from a terminal
  // outside the logger, including files not written yet, so the glob is the accurate reach.
  /**
   * Defines the exemption that lets the seed scripts write to stdout and stderr.
   *
   * These modules run once from a terminal, so stdout and stderr are their interface rather than a
   * debugging leftover. Permanent by design: it holds for every file the directory will ever hold.
   */
  const SeedConsole = { files: ['src/seed/*.ts'], rules: { 'no-console': 'off' } };

  export default [...config, SeedConsole];
  ```

- **One file or a handful of sites takes the inline directive instead.** Where particular code
  violates the rule rather than the nature of the target, disable at each site with
  `eslint-disable-next-line` and its `--` explanation.
- **Never add a config entry per awkward case.**

  ```js
  // Disallowed: two files happened to need it, which is not a property of `src/seed/`. The entry
  // exempts every file the directory will ever hold, for a reason that was never about the
  // directory. The two sites take `eslint-disable-next-line
  // @typescript-eslint/no-unnecessary-condition -- ...` instead, each carrying the reason it is
  // there — the third-party declaration whose guarantee the type overstates.
  export default [
    ...config,
    {
      files: ['src/seed/**'],
      rules: { '@typescript-eslint/no-unnecessary-condition': 'off' },
    },
  ];
  ```

- **The inline route is open only where the catalog allows it.** A rule may be disabled inline only
  as its entry in `tooling/eslint/src/support/rules/disable-catalog.mjs` permits: `Limited`,
  `LimitedTestOnly`, or `Never`, the implicit category of every rule the catalog does not name.
- **Where the catalog says `Never`, neither route is available, and a config-level entry is not the
  way around it.**
- **Every entry carries its explanation and its removal condition, as a doc on a named constant that
  holds the entry, declared above the exported array (a node file takes no comment): what the inline
  `--` explanation carries, plus what would have to be true to remove it.**
- **"Permanent by design" is a valid removal condition only when stated with its reason.** This
  covers every scoping shape: a `files` override, an `ignores` entry, and the inverted
  `ignores`-plus-`rules` form.

  ```js
  // Correct: the explanation and the removal condition are a doc on the constant holding the entry.
  /**
   * Defines the exemption that lets the seed scripts print their progress.
   *
   * The scripts run outside the Nest application context, so no logger exists to route a line
   * through. Removed once the seed runs inside the application.
   */
  const SeedScriptConsole = { files: ['src/seed/**/*.ts'], rules: { 'no-console': 'off' } };

  export default [...config, SeedScriptConsole];
  ```

  ```js
  // Disallowed: the same explanation as a comment inside the entry, which a node file never holds.
  export default [
    ...config,
    {
      /* The scripts run outside the Nest application context, so no logger exists to route a line
         through. Removed once the seed runs inside the application. */
      files: ['src/seed/**/*.ts'],
      rules: { 'no-console': 'off' },
    },
  ];
  ```

- Where a systemic exemption belongs depends on how far the file class reaches.
- **A class every workspace shares belongs in the shared configuration's own modules
  (`docs/wiki/practices/monorepo/guardrails/eslint.md`), not repeated per workspace.**
- **A rule wrong for an entire workspace is turned off in that workspace's own `rules` block with
  its reasoning recorded.**
- **Generated output and build artifacts are the same case as `src/seed/`.**
- **No exemption is a backlog.**
- **Existing violations of a rule that should stay on are grandfathered, never scoped away.**

The comment conventions a directive sits alongside are
`docs/wiki/practices/code-quality/style/commenting/comments.md`. The justification contract for
every other escape mechanism, such as a coverage pragma, is
`docs/wiki/practices/code-quality/guardrails/escape-hatches.md`.
