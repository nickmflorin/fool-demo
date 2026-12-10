<!-- Rule-sync: a734eddfdbec -->

# The Shared UI Package Depends on No Router

This page argues why `@ui/base` imports nothing from `react-router` and declares no dependency on
it, where a component that reads the router goes instead, and which modules still carry the import.

## Content

`@ui/base` is compiled from source by every frontend, so a dependency it declares is a dependency
each of them compiles against, whether or not the frontend has a use for it. The router is the
sharpest case.
[Zones of Responsibility](../../../monorepo/structure/packages/zones-of-responsibility.md) already
places the router with the application: a route shape, a path builder and the location are decisions
the consumer makes, and the package receives their results as props. A dependency on the router
package is the same decision taken at the manifest: it fixes which router every consumer runs, binds
the package's own modules to that router's hooks, and reaches a consumer that never routes at all.

The cost shows up before any consumer does. A component that calls `useLocation` or renders `Link`
cannot be rendered outside a router, so every spec and every story of it stands one up first, and a
test of a locale switcher spends its first lines on a memory router rather than on the switcher. A
component that takes the location as a prop renders anywhere.

So no module under `ui/base/` imports from `react-router`, and `ui/base/package.json` declares no
dependency on it in any block. A component that reads the router (a link, the current location, a
navigation, a route's error, a loader's streamed promise) is written in the frontend that owns the
route, or in a satellite UI package that depends on both `@ui/base` and `react-router`. What a
satellite holds, what stays in `@ui/base` and the worked example of the split are
[UI Packages](../../../monorepo/structure/packages/ui/contract.md)'s, so this page does not restate
them. The dividing line is what the component would have to import: the moment the answer is
`react-router`, the component has left the package.

### No Router Import Reaches the Shared Package

The import itself is what this page rules out. A component under `ui/base/` that calls a router hook
compiles every consumer against the router, so it takes the router's answer as a prop and a
component above it, in a workspace that declares the router, reads the hook:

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

### What Still Carries the Import

<!-- transitional: ui-base-router-independence
     refresh: a module named here drops its router import, or a dependency block drops react-router
     expires: @ui/base declares no dependency on react-router and no module in it imports the router
     then: delete this section -->

> **Transitional.** Six modules and two manifest declarations still carry the dependency, and each
> is legacy awaiting migration rather than precedent.

`ui/base/package.json` declares `react-router` as a peer dependency and as a development dependency,
and these modules import it:

- **`src/auth/server/middleware.ts`**: `redirect`, `createContext` and the middleware types
- **`src/components/layout/shell/app-shell-sidebar.tsx`**: `Link`
- **`src/components/localization/locale-switcher.tsx` and `src/telemetry/telemetry-agent.tsx`**:
  `useLocation`
- **`src/i18n/localize-to.ts` and `src/i18n/use-localized-navigate.ts`**: `To`, `NavigateOptions`
  and `useNavigate`

Each moves to the frontend that renders it, or to a UI package depending on both, as
[Change Scope](../../../workflow/change-scope.md#existing-code-and-prose-convert-when-a-change-edits-them-never-in-a-sweep)
sets out, and no new module joins the list. The specs beside these modules leave with them.

<!-- /transitional -->

### Applying the Convention

The convention governs every new module and every module already being edited.
`larder/no-react-router-dependency` reports each import of the router from a `.ts` or `.tsx` module
under `ui/base/src/` or `ui/base/tests/`, `yarn docs:transitional:check` reports the transitional
region on this page once its condition arrives, and review holds the rest.
