<!-- Generated from .rule-library/monorepo/dependencies/single-version-policy.md by `yarn rules:build` — edit the library file, never this one. Rule body: 94635bffae17 -->

# Single Version Policy

- **An external dependency used by two or more workspaces is declared once, in the `catalog:` section of `.yarnrc.yml`, and referenced from every `package.json` as `catalog:`.**
- **Never repeat a version string in a workspace `package.json` for a shared dependency, and never upgrade one workspace's copy in isolation: change the catalog entry.**
- **Internal packages are referenced as `workspace:*`, never by version.**
- **A `package.json` that declares `typescript` outside `peerDependencies` also declares `@typescript/native` as `catalog:`, and a missing declaration goes in the same dependency block.**
- **A group of packages that must stay pinned together on a version other than the default lives in a named catalog, referenced as `catalog:<name>`, rather than as scattered literal versions.**

## Enforcement and Exceptions
- **Adding an exception means editing `yarn.config.cjs`, and never without saying why in the same change.**
- **A JavaScript tool the root already installs is reached by its root binary's path and never declared a second time.**
- **Treat a bump that fails the age gate as the gate working, and wait rather than pinning the fresh version.**

## `yarn up` Rewrites a Catalog Reference
- **Never run `yarn up` against a dependency declared as `catalog:`, because the install then ends in `YN0084: Constraint check failed`.**
- **Upgrade a shared dependency by editing its catalog entry in `.yarnrc.yml` and running `yarn install`.**

Full rule: .rule-library/monorepo/dependencies/single-version-policy.md
