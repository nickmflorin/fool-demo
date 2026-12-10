<!-- Generated from .rule-library/monorepo/structure/ui-workspaces/feature-imports.md by `yarn rules:build` — edit the library file, never this one. Rule body: 8c8788f197d0 -->

# Feature Imports

No two features import each other, at any level, so the graph of features has no cycle. Where a
feature sits, and when one nests inside another, is
`docs/wiki/practices/monorepo/structure/ui-workspaces/features.md`.

## The Graph of Features Has No Cycle
- **No two features import each other, directly or through other features.**
- **A type-only import counts as an import.**
- **A spec file is outside the rule.**
- **In an app whose `eslint.config.mjs` assigns `larder/feature-import-order`, the lint rule holds the graph to no cycle.**
- **The lint rule reports a file under a feature the order does not list, and an import of a feature the order does not list.**
- **Where the lint rule is not assigned, this rule and the review that reads it hold the graph to no cycle.**
- **A change that adds, renames, nests or removes a feature updates its app's `feature-order.json` in the same change**, listing each feature after every feature it imports.
- **`docs/wiki/reference/workspaces/apps/<app>/feature-dependencies.md`, which `yarn docs:feature-map` generates, lists what each feature of the app imports.**

## Imports Between a Parent and Its Sub-Features
- **A feature that holds sub-features is counted apart from each of them**: everything under the feature outside its `features/` folder is one node, and each sub-feature is another.
- **Between a parent and a sub-feature, imports go one way.**
- **A parent whose members hold what its sub-features share is imported by them and imports none of them.**
- **What composes several sub-features is the route, or a sibling sub-feature, never the parent they import.**

## Breaking a Cycle Between Two Features
- **The shared piece moves to a place both may import**: the parent's own members, or `components/` where it names no domain.
- **The composing piece moves to the route, or is passed in as a child, a slot or a prop.**
- **The two features are one subject, and they merge.**

## Applying the Convention
- **A pair of features that already import each other converts when a change edits either of them**, never in a sweep, per `docs/wiki/practices/workflow/change-scope.md`.

Full rule: .rule-library/monorepo/structure/ui-workspaces/feature-imports.md
