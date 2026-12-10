<!-- Generated from .rule-library/workspaces/ui/base/localization-library-independence.md by `yarn rules:build` — edit the library file, never this one. Rule body: 084f87b41c1e -->

# The Shared UI Package Depends on No Localization Library

- **No module under `ui/base/` imports from `intlayer`, `react-intlayer` or an `@intlayer/*` package.**
- **A `@ui/base` component takes its copy from its consumer, as props typed `string` or `ReactNode`, and takes the locale as a prop where it formats by one.**
- **Code that reads the localization library is written in the frontend that needs it, or in a satellite UI package that depends on both `@ui/base` and the library**, per `docs/wiki/practices/monorepo/structure/packages/ui/contract.md`.
- **`ui/base/package.json` declares no dependency on the library**, per `.rule-library/workspaces/ui/base/localization-library-independence/localization-library-dependencies.md`, **and `ui/base/` gains no content dictionary**, per `.rule-library/code-quality/react/content-dictionaries.md`.

## What Still Imports the Library
- **No new module or export joins the list.**
- **A listed module leaves when a change already edits it, never in a sweep**, for the frontend that renders it or a satellite that depends on both.
- **The specs beside these modules leave with them, and `vitest.setup.ts` drops its mocks of `intlayer` and `react-intlayer` once no listed module remains.**

Full rule: .rule-library/workspaces/ui/base/localization-library-independence.md
