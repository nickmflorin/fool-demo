<!-- Rule-sync: b0be8d5e54e2 -->

# UI Packages

This page argues what a UI package declares under each of the two delivery models, what follows from
the just-in-time one (where its exports point, and what it must declare for its consumers'
bundlers), why the UI packages form a star around `@ui/base` with every other one a satellite
holding only what its one extra dependency needs, and why no UI package can size itself against the
window whichever model it is. This page's rule does not reach a test file: a `*.test.*` or
`*.spec.*` file is outside it.

A **UI package** is a component library or micro-frontend other workspaces render. What it shares
with every package is [packages/](../index.md), and how it splits its sources is
[UI Folders](../../ui-workspaces/folders.md), which it shares with every frontend.

## What a UI Package Declares

A UI package changes five surfaces of the shape every workspace carries:

| Surface      | A UI package declares                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| tsconfig     | `@tooling/tsconfig/tsconfig.react-app.json` for `tsconfig.json`; an emit config over `src/` where compiled          |
| Sources root | `src/`                                                                                                              |
| Producing    | `compile` where compiled; none where just-in-time. Never `build`                                                    |
| `exports`    | One subpath per module or per domain, with no root entry, over `src/` where just-in-time and `dist/` where compiled |
| Deployment   | None. It reaches production inside whatever renders it                                                              |

## A UI Package Is Just-in-Time or Compiled

A UI package is one of the two delivery models [The Package Contract](../contract.md) defines,
declared as `workspace.delivery` in its manifest and held by that page to the scripts and `exports`
the table above lists. Nothing about rendering components rules out either. A compiled UI package
would emit, or bundle, its components to `dist/` and follow the emit contract
[Reusable Packages](../reusable/contract.md) states. The rest of this page describes the
just-in-time model, which is the one to reach for unless a consumer outside a bundler needs the
package.

A just-in-time UI package ships source rather than an emit, so its `exports` point into `src/`:

```json
// Correct, in a just-in-time package: each target is the source a consumer's bundler compiles.
{
  "exports": {
    "./components/buttons": "./src/components/buttons/index.ts",
    "./features/larder": "./src/features/larder/index.ts"
  }
}

// Disallowed, in the same package: the targets point into dist/, which no script of it produces.
{
  "exports": {
    "./components/buttons": "./dist/components/buttons/index.js",
    "./features/larder": "./dist/features/larder/index.js"
  }
}
```

Every application that renders it compiles it with its own bundler. Compiling in each application
lets one component library serve applications whose build targets differ, and it removes the
build-order dependency a `dist/` would create between the package and everything that renders it.

The cost is the one thing to hold in mind while editing. A change to a just-in-time UI package
reaches every consumer at their next build, with no emitted artifact in between and no version to
pin against, which is why [Change Scope](../../../../workflow/change-scope.md) has the call sites
found before the public surface moves rather than after a consumer fails to compile.

Shipping source also means the consumers' bundlers read this package's manifest, so a field that
would be inert in a compiled package is load-bearing in a just-in-time one. `sideEffects` is the one
that bites: a bundler told a package is side-effect-free drops its stylesheet imports as unused and
the components arrive unstyled, so a just-in-time UI package declares `sideEffects` where its
modules have them. [Workspace Manifest Fields](../../manifests.md) carries the field and why it is
not a publishing one.

```json
// Correct: the stylesheets are side effects, so a consumer's bundler keeps their imports.
{ "sideEffects": ["**/*.css"] }

// Disallowed: the package claims no side effects, so a consumer's bundler drops its stylesheet
// imports as unused.
{ "sideEffects": false }
```

## No Root Entry Point

A UI package's `exports` map declares one subpath per module or per domain and no `.` entry, so a
consumer cannot import through a barrel even by accident
([Browser Bundle Imports](../../../../code-quality/code-organization/browser-bundle-imports.md)
carries the argument). A domain is exported once, as `./features/<domain>`, which
[Feature Anatomy](../../ui-workspaces/features.md) states.

```json
// Correct: one subpath per module or per domain, and no root entry to import a barrel through.
{
  "exports": {
    "./components/buttons": "./src/components/buttons/index.ts",
    "./features/larder": "./src/features/larder/index.ts"
  }
}

// Disallowed: a `.` entry, which makes the package root a barrel any consumer can import through.
{
  "exports": {
    ".": "./src/index.ts",
    "./components/buttons": "./src/components/buttons/index.ts",
    "./features/larder": "./src/features/larder/index.ts"
  }
}
```

## UI Packages Form a Star Around `@ui/base`

`@ui/base` is the hub: it depends on no other UI package, and every other UI package depends on it.
Every other UI package is a **satellite**, which exists for the runtime libraries the hub may not
take (a router, an i18n runtime) and depends on the hub, those libraries and no other UI package. A
frontend depends on the hub and on whichever satellites it needs. The edges are therefore `@ui/base`
→ one satellite → a frontend, and never satellite → satellite:

```text
Correct: a satellite depends on the hub and no other UI package; a frontend takes what it needs.
  ui/base             depends on no UI package
  ui/navigation       depends on @ui/base and react-router
  apps/<frontend>     depends on @ui/base and @ui/navigation

Disallowed: a chain, where the second satellite reaches the hub through the first.
  ui/base → ui/navigation → ui/<other> → apps/<frontend>
```

Libraries that need each other share one satellite: a locale-prefixed link would need the router and
an i18n runtime, so one satellite holds both rather than two satellites with one importing the
other.

The star is what keeps a satellite optional. A frontend with no router and no locale takes the hub
and leaves the navigation satellite alone, which it can do only while nothing it does need depends
on that satellite in turn. A chain makes every satellite above the break a dependency of every
frontend below it, whether or not the frontend uses it, and a change in the hub reaches those
frontends through two packages rather than one, so a defect surfaces two workspaces away from where
it was written.

The shape is held by the `workspace.dependents` lists rather than by review, since
[Dependents](../../../dependencies/dependents.md) feeds `yarn constraints` and
`larder/no-unlisted-workspace-imports` from them: the hub lists `subtype:ui` beside
`subtype:frontend`, and a satellite lists `subtype:frontend` alone, so a satellite that declares or
imports another is refused at the manifest and at the import. A wrong list cannot reopen the chain,
because `larder/no-ui-imports-outside-base-star` refuses the two edges no list can admit, the hub
into any UI package and one satellite into another, whatever a list says.

```json
// Correct, in ui/base/package.json: the hub admits every frontend and every satellite.
{ "workspace": { "dependents": ["subtype:frontend", "subtype:ui"] } }

// Correct, in a satellite's package.json: only a frontend may depend on it.
{ "workspace": { "dependents": ["subtype:frontend"] } }

// Disallowed, in a satellite's package.json: another satellite may now depend on this one, which
// is where a chain begins.
{ "workspace": { "dependents": ["subtype:frontend", "subtype:ui"] } }
```

## A Satellite Holds the Mechanical Half Only

A satellite exists because its dependency cannot enter the hub, and that is the whole of its reason
to exist. It holds what cannot be written without that dependency: the hook that reads the router,
the wrapper that hands what the router knew to a `@ui/base` component as props, the server helper
that builds a redirect. The markup, the styling, the copy slots and the component the reader sees
live in `@ui/base`, where every frontend can render them with or without the satellite. A module in
a satellite renders a `@ui/base` component with the values its dependency supplied, declares no
class list and no element of its own beyond that render, and is as short as its dependency allows.

The alternative is a satellite that grows into a second component library. Once a router-aware
component carries its own markup, the next component beside it does too, and the frontend with no
router has lost access to UI that never needed one. The test is deletion: remove the dependency's
import from the module, and whatever still compiles and is worth keeping belonged in `@ui/base`.

```tsx
// Disallowed, in ui/<satellite>/src/components/errors/RouteErrorBoundary.tsx: the satellite
// imports a button from the hub and the hook from the router, then writes the markup around them
// itself, so the component the reader sees has moved into the satellite with the hook.
import type { FC } from 'react';

import { Button } from '@ui/base/components/buttons/legacy';
import { useRevalidator } from 'react-router';

export const RouteErrorBoundary: FC<RouteErrorBoundaryProps> = ({
  description,
  retryLabel,
  title,
}) => {
  const { revalidate, state } = useRevalidator();
  return (
    <div className='flex flex-col items-center gap-4 p-8'>
      <h2 className='text-lg font-semibold'>{title}</h2>
      <p className='text-muted-foreground'>{description}</p>
      <Button isDisabled={state !== 'idle'} onClick={revalidate}>
        {retryLabel}
      </Button>
    </div>
  );
};
```

```tsx
// Correct, in the same file: the satellite imports the finished message from the hub and the hooks
// from the router, reads the router, and hands what it read to the message as props. The markup
// stays in @ui/base.
import type { FC } from 'react';

import { ErrorBoundaryMessage } from '@ui/base/components/errors';
import { useRevalidator } from 'react-router';

export const RouteErrorBoundary: FC<RouteErrorBoundaryProps> = ({ error, ...props }) => {
  const { revalidate, state } = useRevalidator();
  return (
    <ErrorBoundaryMessage
      {...props}
      error={error}
      isRetrying={state !== 'idle'}
      onRetry={revalidate}
    />
  );
};
```

## A UI Package Cannot See the Window

A component in a UI package renders into a box whose width it cannot know, and
[Zones of Responsibility](../zones-of-responsibility.md) binds it: it reads the box it was handed,
never the viewport. A component that changes shape with its width does so through a container query
on a container it declares itself, and sizes that container in its own stylesheet.

```tsx
// Correct: the rail declares its own container, and its padding reads the width it was handed.
export const ItemRail: FC<PropsWithChildren> = ({ children }) => (
  <nav className='@container/rail'>
    <div className='px-1 @min-[240px]/rail:px-2'>{children}</div>
  </nav>
);
```

```tsx
// Disallowed: the padding reads the viewport, a width the application's layout owns and the rail
// never sees.
export const ItemRail: FC<PropsWithChildren> = ({ children }) => (
  <nav>
    <div className='px-1 min-[960px]:px-2'>{children}</div>
  </nav>
);
```

[Zones of Responsibility](../zones-of-responsibility.md) argues why the window is the application's
to read and never the package's.
