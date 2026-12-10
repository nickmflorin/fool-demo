<!-- Generated from .rule-library/monorepo/guardrails/eslint.md by `yarn rules:build` — edit the library file, never this one. Rule body: 7f76eb3bb9f8 -->

# ESLint Configuration Is Shared and Layered

Lint configuration is defined once, in the `@tooling/eslint` tooling workspace, and every workspace
consumes it through a thin config of its own:

- **Never fork the base.**
- **The parser wiring belongs to the shared config.**
- **A file no tsconfig includes fails to parse, and takes the first rung that fits.**
- **Give the file a nested `tsconfig.json` as its nearest config, with emit off, such as `.storybook/tsconfig.json`.**
- **Use a build/check split, where the stray files sit inside `src/`: `tsconfig.json` is the wide surface and `tsconfig.build.json` the narrow gate.**
- **For a lone root-level file alone, use `allowDefaultProjectFor([...])` from `@tooling/eslint/rules`.**

## Internal scopes are declared once
- **`InternalScopes` in `tooling/monorepo/src/config/scopes.mts`, which `@tooling/eslint/constants` re-exports, is the one declaration of every package-name scope a workspace carries.**
- **A new folder group or product scope is added there in the change that introduces it, and `yarn workspaces:check` fails a workspace whose name or target name carries a scope the list lacks.**
- **Never add a scope to the import-order pattern or to the constraints file directly.**

## The runner is inherited, the framework is named
- **A workspace never names a runner module.**
- **A harness, whose specs run under Playwright, spreads `configs/harness` after the base, which switches every Vitest rule off.**
- **The root config spreads `configs/harness` too: specs outside every workspace run under `node --test`, and `vitest/no-import-node-test`'s fixer would rewrite their `node:test` import to `vitest`.**
- **Add `configs/react-18` or `configs/react-19` only in a workspace that ships React.**
- **A plugin belongs in the workspace rather than the reusable package when it requires a runtime only that workspace has: `eslint-plugin-storybook` peers on `storybook`, so it stays local.**

## Compose the restricted-\* rules, never assign them
- **Assign `no-restricted-imports`, `no-restricted-syntax` and `larder/no-deprecated-imports` only through `constructRestrictedImportsRule`, `constructRestrictedSyntaxRule` and `constructDeprecatedImportsRule` from `@tooling/eslint/rules`, never directly.**

## The second import-restriction channel is a name, not a mechanism
- **A migration in progress goes under `larder/no-deprecated-imports`, beside the architectural ban under `no-restricted-imports`, never in its place.**
- **An assignment that warns goes through `withGrandfatheredRules` and records the rule id as measured migration debt, as any other grandfathered rule does.**

## A package a workspace cannot depend on has a rule named for it
- **A package a workspace cannot depend on at all is banned by a rule named for it, assigned as a plain `'error'`, never listed as a deprecated import.**
- **A workspace still importing the package records the rule id through `withGrandfatheredRules`**, which promotes it to `error` when the entry is deleted.

## A repo-wide ban gets a rule of its own, never an entry under a shared id
- **A repo-wide ban is a rule in `tooling/eslint/src/plugins/larder/rules/`, named for the constraint it enforces, taking no options, and assigned in the base composition, never an entry under a shared id.**

## Severity is error, off, or the workspace-level migration constant
- **A rule is at `error` or it is not enabled.**
- **The shared configuration sets no warnings of its own**: every rule it enables by name is an error.
- **Never add `GrandfatherRuleSeverity`, or any `'warn'`, to a module in `tooling/eslint`.**
- **A bare `'warn'` anywhere in any config is a policy violation: the rule deserves `error`, or the constant plus its comment, or `off` with its reasoning recorded where it sits.**
- **Never reach for an inline disable to make new code pass.**
- **Grandfathering happens in the workspace config, and only when all three of the following hold.**
- **The workspace still violates the rule _after_ the auto-fix pass, measured by running the linter and never assumed.**
- **No fixer resolves the rule.**
- **No count is recorded beside the entry, since a number in a comment goes wrong the first time a violation is fixed or added and nothing reports the drift.**
- **Grandfathering goes through the `withGrandfatheredRules` transform from `@tooling/eslint/rules`, never an appended severity entry, which would re-enable the rule over earlier scoped `off`s.**
- **Every use of `withGrandfatheredRules` is temporary, and a rule that sits there indefinitely is a failed adoption.**
- **A change that clears a workspace's last violation of a grandfathered rule removes that rule from the workspace's list in the same change, unasked.**
- **A rule not adopted at `error` is off, never at `warn`, because a warn rule still autofixes.**
- **A rule judged useful but blocked from adoption is off with an entry in `docs/wiki/reference/workflows/eslint/eslint-deferred-rules.md` stating its purpose and the condition that unblocks it.**
- **A rule considered and declined is off as a recorded rejection.**
- **Grandfathering holds an adopted rule's measured backlog, never a rule that has not been adopted.**

### An Intentional `off` Is Scoped and Says Why
- **Every rule starts at `error`, in a new workspace as much as in the shared configuration: a workspace is created clean, never with rules softened until the code catches up.**
- **A rule is turned `off` only where it is wrong for a kind of file, scoped by `files` to those files, with a comment stating why.**
- **The reason is about the files, never about the effort of complying: a count of violations is a reason to grandfather, never a reason to turn a rule off.**

### A Local File's Findings Are Reported as Warnings
- **`configs/base/local-files.mjs`, last in the composition, gives those files a processor that reports every error a rule raises as a warning, and leaves a file that could not be parsed at `error`.**
- **The processor sets no rule to `warn`: every rule stays at `error` for every other file, and a local file's warning is not a grandfathered rule.**
- **The patterns match the marker alone, qualified with the extensions the composition lints, because a `files` pattern makes every file it matches lintable and a bare `*.local.*` would hand ESLint a `.prettierignore.local` to parse.**
- **The processor asks git whether the file is ignored before lowering anything, so a tracked file carrying the marker keeps its errors.**
- **A file takes the last processor that matches it, so the entry sits last, after the JSON module's, and wraps the JSON files' own processor rather than replacing it.**

## Every Workspace Carries the Same Format Config
- **`eslint.config.format.mjs` is identical in every workspace, copied from a sibling unchanged, with no doc block on the call.**
- **`eslint:format:fast` never substitutes for the full lint anywhere that verifies: not in the check runner's passes at `Stop` and at a commit, which run every program-free rule, and never in CI.**

## Do not "clean up" the version pins
- **`settings.react.version` is pinned rather than `'detect'`, which calls a removed context API and throws.**
- **`react/forward-ref-uses-ref` and `react/jsx-filename-extension` are absent, because enabling either throws at load.**
- **Re-test against the pinned versions before touching any of the three.**
- **New React rules come only from `@eslint-react`, never from the legacy plugin, and a legacy rule is switched off in the same change that enables its modern equivalent.**
- **`eslint-plugin-yml` stays on its v1 line: v3 registers YAML through ESLint's languages API, under which every unscoped rule in the composition hard-errors on `.yml` files.**

## A rule runs at the tier its timing allows, and a fixable violation is left to the fixer
- **A newly enabled rule needs no entry: a program-free rule lands at `Stop` and a type-aware one on request.**
- **An entry is written only to promote a rule to the `edit-safe` tier or to withhold its fixer there.**
- **A type-aware fix is a request, never a `Stop`: the type-aware rules that have a fixer, such as `@typescript-eslint/dot-notation`, ride through `eslint:changed`.**

Full rule: .rule-library/monorepo/guardrails/eslint.md
