# The larder Plugin

The `larder` plugin is the namespace under which this repository publishes the ESLint rules it
writes itself. It lives at `tooling/eslint/src/plugins/larder`, is registered as `larder`, and every
rule authored here is configured as `larder/<rule>`.

Every other plugin the shared configuration registers is a third-party package. This one is the
repository's own, and it exists so that there is somewhere for a rule written here to live, whatever
that rule turns out to check.

## What It Is For

Some conventions this repository holds are checkable and have no third-party rule behind them.
`support/rules/` holds option builders for rules ESLint or a plugin already ships, and implements no
rule, so a check for such a convention needs a home of its own. The plugin is that home. It carries
no opinion about what a rule does: a rule here may implement its own check against the AST, or
republish one that already exists under a name this repository controls.

A rule owes, before it lands, fixture tests over violating and conforming cases, documentation of
the invariant it enforces, and an auto-fix wherever one is safe. That standard applies to any rule
that implements a check. A rule that only republishes an existing implementation has no `create` to
fixture-test and no invariant of its own to document, so what binds it is the placement, the
registration and the coverage gate below.

## Layout

The plugin object sits beside a `rules/` directory that holds one file per rule, with a subfolder
for each family of rules that share a subject:

```text
tooling/eslint/src/plugins/
└── larder/
    └── rules/                 # one file per rule
        ├── import-boundaries/ # the rules that police an import edge between workspaces
        └── unknown-downcasting/
```

The entry point is `larder/index.mjs`, which exports `LarderPlugin`: its meta, plus the `rules` map.
Each rule module exports its `RuleModule`, so a new rule is a new file under `rules/` and an entry
in the map.

`support/rules/` is a different surface despite the neighboring name. It holds the **option
builders** a workspace config calls (`constructRestrictedImportsRule` and its siblings) and no rule
implementations at all. A rule implementation lives under `plugins/<namespace>/rules/`.

## How It Is Registered

The plugin is registered internally, by `configs/base/core.mjs`:

```js
import { LarderPlugin } from '../../plugins/larder/index.mjs';

export default [
  {
    plugins: { larder: LarderPlugin },
    rules: {
      /* ... */
    },
  },
];
```

Internal registration rather than an export-map subpath is what keeps the plugin itself out of the
package's public surface: a workspace never imports the plugin module, it reaches the `larder`
namespace through the composition it already spreads. Flat config merges the `plugins` of every
config object that applies to a file, so a workspace can reference `larder/<rule>` in an entry of
its own without registering anything.

Registering a rule does not enable it. `configs/base/core.mjs` assigns a rule at `error` only where
it is wrong in every workspace alike, and leaves every other rule to the `eslint.config.mjs` of the
workspaces it applies to. A workspace that has not yet migrated off what a base-assigned rule
forbids grandfathers it, so its reports are warnings until the migration ends.

## The Rules It Publishes

The `rules` map of `LarderPlugin` in `plugins/larder/index.mjs` is the full list. What each rule
checks, and why, is the doc block on the rule's own declaration, exported as `<PascalCaseName>Rule`
from the file under `plugins/larder/rules/` named for the rule.

### Why `larder/no-deprecated-imports` Is an Alias

`larder/no-deprecated-imports` is core's own `no-restricted-imports` under a second id, taking the
same options and producing the same reports. It exists because ESLint's flat config resolves **one
severity and one options object per rule id**, and a workspace needs two: its architectural import
bans describe mistakes and belong at `error`, while an import it is actively migrating off describes
a state the codebase is currently in, where `error` would gate every branch until the conversion
finished.

Nothing in a rule implementation can resolve that. Severity is a config-level decision (no `meta`
field, no option and no hook a rule can reach), so a rule cannot make some of its own reports warn
and others error. A second rule id is the only mechanism available, and an alias is the cheapest way
to get one that behaves identically. `resolveDeprecatedImportsRule` in
`plugins/larder/rules/no-deprecated-imports.mjs` resolves the implementation from ESLint's
`eslint/use-at-your-own-risk` registry.

A workspace assigns it through a builder from `@tooling/eslint/rules`, like the other restricted
rules:

```js
import {
  constructDeprecatedImportsRule,
  DeprecatedLinkImports,
  withGrandfatheredRules,
} from '@tooling/eslint/rules';

export default withGrandfatheredRules(
  [
    ...config,
    {
      rules: {
        'larder/no-deprecated-imports': constructDeprecatedImportsRule({
          paths: DeprecatedLinkImports,
        }),
      },
    },
  ],
  ['larder/no-deprecated-imports'],
);
```

The separate rule id buys a separate severity and **no exemption from the severity policy**. An
assignment that warns still goes through `withGrandfatheredRules` and still records the rule id as
measured migration debt, so it stays findable through the one query that finds every other
grandfathered rule.

## Coverage

`src/plugins/**` is in the coverage `include` list in `vitest.config.mts` and held to the package's
100% thresholds, and `tests/plugins/larder-plugin.test.mjs` pins the registry to the rule modules.

One spec pins the alias to the object ESLint's own registry returns:

```js
expect(resolveDeprecatedImportsRule(builtinRules)).toBe(builtinRules.get('no-restricted-imports'));
```

`eslint/use-at-your-own-risk` is an unstable API carrying no compatibility guarantee across an
ESLint major. That assertion turns a withdrawal of it into a failing test rather than a rule that
quietly stops existing.
