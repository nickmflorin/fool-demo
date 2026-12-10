---
description:
  '@ui/base imports nothing from react-router and declares no dependency on it; a module that needs
  the router lives in the consumer or in a UI package that depends on both'
paths:
  - 'ui/base/**'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.dependencies', 'architecture.boundaries']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/workspaces/ui/base/router-independence.md -->

# The Shared UI Package Depends on No Router

- **No module under `ui/base/` imports from `react-router`, and `ui/base/package.json` declares no
  dependency on it in any block.**
- **A component that reads the router (a link, the current location, a navigation, a route's error,
  a loader's streamed promise) is written in the frontend that owns the route, or in a satellite UI
  package that depends on both `@ui/base` and `react-router`.**
- What a satellite holds, what stays in `@ui/base`, and the worked example of the split are
  `docs/wiki/practices/monorepo/structure/packages/ui/contract.md`.
- `docs/wiki/practices/monorepo/structure/packages/zones-of-responsibility.md` places the route
  shape, the path builder and the location with the application.

## No Router Import Reaches the Shared Package

```tsx
// Disallowed, in ui/base/src/components/errors/ErrorBoundaryMessage.tsx: the package imports the
// router, so every consumer compiles against it, routed or not.
import { useRevalidator } from 'react-router';

export const ErrorBoundaryMessage: FC<ErrorBoundaryMessageProps> = ({ title }) => {
  const { revalidate, state } = useRevalidator();
  /* ... */
};

// Correct, in the same file: the router's answer arrives as props, so the component renders
// without a router.
export const ErrorBoundaryMessage: FC<ErrorBoundaryMessageProps> = ({
  isRetrying,
  onRetry,
  title,
}) => {
  /* ... */
};
```

## What Still Carries the Import

<!-- transitional: ui-base-router-independence
     refresh: a module named here drops its router import, or a dependency block drops react-router
     expires: @ui/base declares no dependency on react-router and no module in it imports the router
     then: delete this section -->

> **Transitional.** Six modules and two manifest declarations still carry the dependency, and each
> is legacy awaiting migration rather than precedent.

`ui/base/package.json` declares `react-router` as a peer dependency and as a development dependency,
and these modules import it:

- `src/auth/server/middleware.ts`: `redirect`, `createContext` and the middleware types
- `src/components/layout/shell/app-shell-sidebar.tsx`: `Link`
- `src/components/localization/locale-switcher.tsx` and `src/telemetry/telemetry-agent.tsx`:
  `useLocation`
- `src/i18n/localize-to.ts` and `src/i18n/use-localized-navigate.ts`: `To`, `NavigateOptions` and
  `useNavigate`

- **A listed module moves to the frontend that renders it, or to a UI package depending on both,
  when a change already edits it.**
- **No new module joins the list.**
- **The specs beside these modules leave with them.**

<!-- /transitional -->

## Applying the Convention

`larder/no-react-router-dependency` reports each import of the router in a `.ts` or `.tsx` file
under `ui/base/src/` or `ui/base/tests/`, `yarn docs:transitional:check` reports the region above
once the condition arrives, and review holds the rest.
