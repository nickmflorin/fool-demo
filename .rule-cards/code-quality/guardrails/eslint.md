<!-- Generated from .rule-library/code-quality/guardrails/eslint.md by `yarn rules:build` — edit the library file, never this one. Rule body: 2d64ee42c8dd -->

# ESLint

Disabling a rule is a last resort. Every rule is `Never` by default, and only the rules catalogued
below may be disabled at all.

## What This Rule Governs, and What It Does Not
- **Never hand-format around ESLint or Prettier.**
- **When a rule or a formatting decision is wrong, change the shared configuration rather than working around it at the call site.**

## A Grandfathered Rule Is Not Optional
- **New and modified code satisfies a grandfathered rule as though it were an error.**
- **Every use is temporary.**
- **Never resolve a grandfathered rule by disabling it, by setting it to `off`, or by writing the violating form and leaving it.**

### A Warning Is Never Suppressed
- **Everything the bar below demands of an error it demands of a warning.**
- **If the code can be written so that it works, does the same thing and does not violate the rule, it is written that way.**
- **"Only a warning" is never a reason for a directive.**
- **Leave an out-of-scope warning reported.**
- **Cite every rule at `error`, in every document, including one sitting at `GrandfatherRuleSeverity`.**
- **State the requirement and name the rule at `error`; the grandfathering is recorded in the workspace config, never in prose.**

## The Bar for a Disable
- **A disable meets the bar `docs/wiki/practices/code-quality/guardrails/escape-hatches.md` sets for every escape.**
- **If the violation can be resolved by writing the code differently, write it differently; never disable a rule merely to silence it.**
- **A directive meets the bar when the constraint is real and external to the code's shape.**
- **A directive fails the bar when it hides a defect the code could fix.**
- **Better still, type the payload at the boundary it enters through, which removes the coercion, the guard and the report together.**
- **Where the report is a warning and the repair is out of scope, the warning stays reported.**

## Which Rules May Be Disabled
- **Every rule is `Never` by default.**
- **A rule absent from the catalog is never disabled, in test or non-test files, under any circumstance; its violations are resolved by changing the code.**
- **A `Limited` rule is disabled in either test or non-test files, only when absolutely necessary, and a `Limited (test only)` rule is never disabled in non-test files and in test files only when absolutely necessary.**
- **The category controls only _where_ the bar above can be met, and never lowers it: "absolutely necessary" still means a genuine false positive or no other way to write the code.**
- **`camelcase`, `max-lines` and `no-await-in-loop` are `off` in `tooling/eslint/src/configs/base/core.mjs`, so a directive against any of them is dead code that itself fails as an unused directive.**
- **The three are candidates for when the rules are enabled, never permission to write a directive now.**
- **`@typescript-eslint/require-await` is catalogued on the same terms: `tooling/eslint/src/configs/base/vitest.mjs` sets it `off` for every test and setup file, so its test-only entry licenses nothing.**
- **`larder/no-wholesale-module-mocks` is catalogued for one context only: a spec's `vi.mock` of a module only the unit under test imports, whose real code must never load.**
- **`larder/no-unsafe-api-client-call` is catalogued for one context only: the blocks of the GraphQL client's own spec that test `__unsafeQuery__` and `__unsafeMutate__` themselves**, disabled with an `eslint-disable` and `eslint-enable` pair around those blocks and never for the whole file.
- **`@eslint-react/no-use-context` is catalogued for one context only: a `useContext` read in a module of `@ui/base` that the Themekit theme compiles under React 18**, disabled with one `eslint-disable-next-line` directive per read and never with a config-level entry, per `docs/wiki/practices/workspaces/ui/base/react-versions.md`.
- **Auto-fixable formatting rules, which Prettier and `--fix` resolve, are `Never`: fix the formatting.**
- **The one exception is `import-x/order`, disable-able in exactly two cases.**
- **The first case is an import that must genuinely hold a position the rule would rewrite.**
- **The second case is the disable-comment cascade, where an `eslint-disable-next-line` on an import (typically for `no-restricted-imports`) introduces whitespace that breaks the ordering, so `import-x/order` is disabled on a subsequent line.**
- **The plugin is registered as `import-x` with no legacy `import` alias, so a directive naming `import/order` suppresses nothing and itself fails as unused.**
- **`import-x/no-useless-path-segments` is catalogued for one context only: a module Node runs directly, importing a directory's `index` barrel.**
- **A bundled or transpiled module has no claim on the entry: there the fix is the shorter specifier.**
- **`@typescript-eslint/ban-tslint-comment` is never disabled, in any file.**

### `no-console`: a More Lenient Bar
- **`no-console` is `Limited`, but may be disabled without meeting the strict "no other way" bar that governs the other `Limited` rules, where structured logging cannot be reached: early bootstrap and environment modules the logger depends on, build and seed scripts, standalone CLI tooling, and a workspace with no structured logger, where the line goes to the console at the level the surfacing table in `docs/wiki/practices/code-quality/error-handling/surfacing.md` gives.**

### `no-restricted-imports`: Only the Wrapper the Restriction Points At
- **The entry licenses one directive: the import, inside the wrapper, of the very thing a restriction routes away from.**
- **The restriction routes rather than forbids: the banned import has a sanctioned replacement in this workspace.**
- **The replacement wraps the banned import rather than reimplementing it.**
- **The directive sits in that replacement, and in no other module.**
- **The restriction and the replacement are declared together, so a reader of either finds the other.**
- **A directive written because the banned import is inconvenient at one call site, or because the replacement has not been built yet, is the restriction being defeated: import the replacement, or build it.**

### `larder/no-process-env`: Only at the Entry Point's One Read, and at a Runtime-Name Reader
- **The entry licenses a directive on the read of `process.env` that a workspace's entry point initializes its environment with, per `docs/wiki/practices/code-quality/environment-variables.md`.**
- **The entry licenses one more directive, on the read of a variable whose name is built at runtime from configuration.**
- **The runtime-name directive carries a `--` reason stating that the names are built at runtime from configuration, so no declaration can name them.**
- **Each read is inline-disabled rather than exempted in the workspace's config, so a second read added to the same file still reports.**
- **A directive anywhere else is a second read of the environment around its declaration, and the read moves onto the declaration instead.**

### `larder/no-unknown-downcasting`: Only at the Module That Presents a Boundary
- **The entry licenses one arrangement: a boundary cast, where one library's export is presented as another library's type for the same runtime value, because the two packages declare incompatible types for it and no schema or guard can verify the difference.**
- **The cast sits in the one module that presents the boundary, so no caller repeats it.**
- **The directive is inline at that cast, with a `--` reason naming both type packages and why neither can be retyped.**
- **The directive is never a config-level `off` or a `files` override, so a second cast added to the same file still reports.**
- **A value whose shape is checkable at runtime takes a schema or a guard instead, per `docs/wiki/practices/code-quality/typescript/type-coercion.md`.**
- **A cast written at a call site because the types are inconvenient there, or over a stale declaration, is the rule being defeated: fix the declaration, or validate the value.**

### `@typescript-eslint/no-unnecessary-condition`: Fix the Type, Never the Check
- **A report from this rule is almost never a false positive: when the check matters at runtime, the defect is in the type, and the type is what gets fixed.**
- **Disabling the rule and deleting the condition are both disallowed.**
- **A type-level way out is taken before a disable is considered.**
- **Index access: widen the value through the reference type.**
- **A value the type claims is always defined that arrives from an HTTP response, `JSON.parse` or a database query is narrowed with a type guard or a schema at the boundary.**
- **An optional chain or `??` on a non-nullable value comes out, or the type says the value can be absent.**
- **A comparison against a value the union does not contain means the union is missing a member or the comparison is dead code, and the code is edited either way.**
- **A disable is warranted only where the type cannot be corrected from inside this repository: a third-party declaration that overstates its guarantees, or a generic position where the checker resolves a type parameter more narrowly than a caller can.**
- **The explanation names which applies and why the type could not be fixed.**

### `react-hooks/refs`: Only for Cross-Module False Positives
- **Disable only a genuine false positive: the rule cannot see into another module, so it reports a ref, or a closure over one, handed to a function it cannot analyze, such as a third-party middleware that stores the ref and dereferences it later, or a local helper that gates a ref-capturing callback and never invokes it during render.**
- **A disable is warranted only once the ref is established not to be dereferenced until an event handler, effect or layout effect runs, and the explanation says where it is dereferenced.**
- **A ref that really is read during render is fixed instead, by moving the read into an effect or holding the value in state.**

### `react/hook-use-state`: Only for a Value Pinned on the First Render
- **Disable only for a value pinned on a component's first render and held without a setter because it must never change, such as a provider that keeps the first component or logger it was given so that an implementation declared inline does not become a new type on every render and remount everything beneath it.**
- **The explanation says what makes the value fixed.**
- **A value meant to follow a prop is derived during render instead.**

### `@typescript-eslint/no-explicit-any`: One Inference Exception, No Directive
- **`no-explicit-any` is `Never`, and no directive against it is ever written.**

## Writing the Directive
- **Target a single line with `eslint-disable-next-line <rule>` on its own line above the code, written in the `/* ... */` block form.**
- **Avoid the trailing `eslint-disable-line` form.**
- **To exempt a block, open with `eslint-disable <rule>` and add a matching `eslint-enable <rule>` shortly after.**
- **Never leave a block-level disable open across unrelated code.**
- **Never write a bare `eslint-disable`, which turns off every rule.**
- **Name the rule and give the reason after a `--` separator, as `docs/wiki/practices/code-quality/guardrails/escape-hatches.md` requires.**
- **A directive that is no longer needed is a defect: `reportUnusedDisableDirectives` is `error` in `tooling/eslint/src/configs/base/core.mjs`, so the lint fails until the directive is deleted.**

## Reviewing a Directive a Diff Adds
- **The directive names a rule.**
- **The directive is scoped to a line, or to a block that closes shortly after.**
- **The catalog under _Which Rules May Be Disabled_ admits the rule for that file.**
- **The code could not be written to avoid the report**, per _The Bar for a Disable_.
- **The directive carries its reason after `--`.**
- **Rate a bare `eslint-disable` that names no rule `blocking`**: it suppresses an unbounded set of rules that nothing downstream reports.
- **Rate a disable that is never re-enabled `blocking`**: it keeps covering whatever moves under it, code nobody has written yet included.
- **Never raise a directive the diff only moved.**

## Config-Level Exemptions
- **The first question is whether the rule can be satisfied: if the code can be written so that it works and does not violate the rule, that is what happens, and no disable of either kind is warranted.**
- **Finding a rule annoying, or judging it unnecessary here, is not a reason: it is an argument for changing the rule's configuration, made once and deliberately.**
- **The test is systemic need, not violation count.**
- **A config-level entry is correct only where every file it matches violates the rule for one structural reason that is a property of the target itself, not of the code someone wrote there.**
- **One file or a handful of sites takes the inline directive instead.**
- **Never add a config entry per awkward case.**
- **The inline route is open only where the catalog allows it.**
- **Where the catalog says `Never`, neither route is available, and a config-level entry is not the way around it.**
- **Every entry carries its explanation and its removal condition, as a doc on a named constant that holds the entry, declared above the exported array (a node file takes no comment): what the inline `--` explanation carries, plus what would have to be true to remove it.**
- **"Permanent by design" is a valid removal condition only when stated with its reason.**
- **A class every workspace shares belongs in the shared configuration's own modules (`docs/wiki/practices/monorepo/guardrails/eslint.md`), not repeated per workspace.**
- **A rule wrong for an entire workspace is turned off in that workspace's own `rules` block with its reasoning recorded.**
- **Generated output and build artifacts are the same case as `src/seed/`.**
- **No exemption is a backlog.**
- **Existing violations of a rule that should stay on are grandfathered, never scoped away.**

Full rule: .rule-library/code-quality/guardrails/eslint.md
