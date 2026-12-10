<!-- Generated from .rule-library/workspaces/ui/base/localization-library-independence/localization-library-dependencies.md by `yarn rules:build` — edit the library file, never this one. Rule body: f4918f85fead -->

# The Shared UI Package Declares No Localization Library

- **`ui/base/package.json` declares no dependency on `intlayer`, `react-intlayer` or an `@intlayer/*` package in any block**: `dependencies`, `peerDependencies`, `devDependencies` or `optionalDependencies`.
- **The workspace whose code reads the library declares it**: the frontend that needs it, or a satellite UI package that depends on both `@ui/base` and the library, per `.rule-library/workspaces/ui/base/localization-library-independence.md`.

## What Still Declares the Library
- **No new declaration joins them.**
- **A declaration leaves once no listed module imports its package.**

## Applying the Convention
- **No lint reads the manifest's dependency blocks, so review holds this rule.**

Full rule: .rule-library/workspaces/ui/base/localization-library-independence/localization-library-dependencies.md
