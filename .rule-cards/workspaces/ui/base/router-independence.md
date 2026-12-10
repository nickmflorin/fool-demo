<!-- Generated from .rule-library/workspaces/ui/base/router-independence.md by `yarn rules:build` — edit the library file, never this one. Rule body: a734eddfdbec -->

# The Shared UI Package Depends on No Router

- **No module under `ui/base/` imports from `react-router`, and `ui/base/package.json` declares no dependency on it in any block.**
- **A component that reads the router (a link, the current location, a navigation, a route's error, a loader's streamed promise) is written in the frontend that owns the route, or in a satellite UI package that depends on both `@ui/base` and `react-router`.**

## What Still Carries the Import
- **A listed module moves to the frontend that renders it, or to a UI package depending on both, when a change already edits it.**
- **No new module joins the list.**
- **The specs beside these modules leave with them.**

Full rule: .rule-library/workspaces/ui/base/router-independence.md
