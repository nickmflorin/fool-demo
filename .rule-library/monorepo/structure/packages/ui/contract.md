---
description:
  'A UI package is just-in-time or compiled, never declares build, points its exports at whichever
  of src/ or dist/ its delivery model reads, and sizes itself against a container it declares rather
  than the viewport; every UI package beside @ui/base is a satellite that depends on the hub and no
  other UI package, and holds only what its one extra dependency needs'
paths:
  - 'ui/**'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'tool'
    by: ['constraints', 'workspaces:check']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['build.workspace', 'architecture.boundaries', 'ux.layout']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/packages/ui/contract.md -->

# UI Packages

A **UI package** is a component library or micro-frontend other workspaces render. It is a package,
so it never stands alone, and `docs/wiki/practices/monorepo/structure/packages/index.md` carries
what that settles. How it splits its sources is
`docs/wiki/practices/monorepo/structure/ui-workspaces/folders.md`, which it shares with every
frontend.

What a UI package changes about the shape every workspace carries:

| Surface      | A UI package declares                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| tsconfig     | `@tooling/tsconfig/tsconfig.react-app.json` for `tsconfig.json`; an emit config over `src/` where compiled          |
| Sources root | `src/`                                                                                                              |
| Producing    | `compile` where compiled; none where just-in-time. Never `build`                                                    |
| `exports`    | One subpath per module or per domain, with no root entry, over `src/` where just-in-time and `dist/` where compiled |
| Deployment   | None. It reaches production inside whatever renders it                                                              |

- **A UI package's `tsconfig.json` extends `@tooling/tsconfig/tsconfig.react-app.json`, and a
  compiled one adds an emit config over `src/`.**
- **A UI package's sources root is `src/`.**
- **A compiled UI package declares `compile`, a just-in-time one declares none, and no UI package
  declares `build`.**
- **A UI package declares no deployment, because it reaches production inside whatever renders it.**

## A UI Package Is Just-in-Time or Compiled

- **A UI package is one of the two delivery models
  `docs/wiki/practices/monorepo/structure/packages/contract.md` defines, declared as
  `workspace.delivery` in its manifest and held by that rule to the scripts and `exports` in the
  table above.**
- **Just-in-time is the one to reach for unless a consumer outside a bundler needs the package.**
- **A compiled UI package follows the emit contract in
  `docs/wiki/practices/monorepo/structure/packages/reusable/contract.md`.**
- **A just-in-time UI package points its `exports` into `src/`, because every application that
  renders it compiles it with its own bundler.**
- **A just-in-time UI package declares `sideEffects` where its modules have them: a bundler told a
  package is side-effect-free drops its stylesheet imports as unused, and the components arrive
  unstyled.** `docs/wiki/practices/monorepo/structure/manifests.md` carries the field.

```json
// Correct, in a just-in-time package: each target is the source a consumer's bundler compiles, and
// the stylesheets are declared side effects.
{
  "exports": {
    "./components/buttons": "./src/components/buttons/index.ts",
    "./features/larder": "./src/features/larder/index.ts"
  },
  "sideEffects": ["**/*.css"]
}

// Disallowed, in the same package: the targets point into dist/, which no script of it produces,
// and the package claims no side effects, so a bundler drops the stylesheet imports.
{
  "exports": {
    "./components/buttons": "./dist/components/buttons/index.js",
    "./features/larder": "./dist/features/larder/index.js"
  },
  "sideEffects": false
}
```

## No Root Entry Point

- **The `exports` map declares one subpath per module or per domain and no `.` entry, so a consumer
  cannot import through a barrel even by accident**
  (`docs/wiki/practices/code-quality/code-organization/browser-bundle-imports.md`).
- **A domain is exported once, as `./features/<domain>`,** which
  `docs/wiki/practices/monorepo/structure/ui-workspaces/features.md` states.

```json
// Correct: one subpath per module or per domain, and no root entry.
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

- **`@ui/base` is the hub: it depends on no other UI package, and every other UI package depends on
  it.**
- **Every other UI package is a satellite, which exists for the runtime libraries the hub may not
  take (a router, an i18n runtime).**
- **A satellite depends on the hub, those libraries and no other UI package.**
- **A frontend depends on the hub and on whichever satellites it needs.**
- **The edges are `@ui/base` → one satellite → a frontend, and never satellite → satellite.**
- **Libraries that need each other share one satellite: a locale-prefixed link needs the router and
  an i18n runtime, so one satellite holds both.**
- **The hub lists `subtype:ui` beside `subtype:frontend`, and a satellite lists `subtype:frontend`
  alone.**
- The `workspace.dependents` lists hold the shape, and `yarn constraints` and
  `larder/no-unlisted-workspace-imports` refuse a satellite that declares or imports another.
- `larder/no-ui-imports-outside-base-star` refuses the two edges no list can admit, the hub into any
  UI package and one satellite into another, whatever a list says.

```text
Correct: a satellite depends on the hub and no other UI package; a frontend takes what it needs.
  ui/base             depends on no UI package
  ui/navigation       depends on @ui/base and react-router
  apps/<frontend>     depends on @ui/base and @ui/navigation

Disallowed: a chain, where the second satellite reaches the hub through the first.
  ui/base → ui/navigation → ui/<other> → apps/<frontend>
```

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

- **A satellite holds what cannot be written without its dependency: the hook that reads the router,
  the wrapper that hands what the router knew to a `@ui/base` component as props, the server helper
  that builds a redirect.**
- **The markup, the styling, the copy slots and the component the reader sees live in `@ui/base`.**
- **A module in a satellite renders a `@ui/base` component with the values its dependency supplied,
  declares no class list and no element of its own beyond that render, and is as short as its
  dependency allows.**
- **The test is deletion: remove the dependency's import from the module, and whatever still
  compiles and is worth keeping belonged in `@ui/base`.**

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

- **A component in a UI package reads the box it was handed, never the viewport,** as
  `docs/wiki/practices/monorepo/structure/packages/zones-of-responsibility.md` binds it.
- **A component that changes shape with its width does so through a container query on a container
  it declares itself, and sizes that container in its own stylesheet.**

```tsx
// Correct: the rail declares its own container, and its padding reads the width it was handed.
export const ItemRail: FC<PropsWithChildren> = ({ children }) => (
  <nav className='@container/rail'>
    <div className='px-1 @min-[240px]/rail:px-2'>{children}</div>
  </nav>
);

// Disallowed: the padding reads the viewport, a width the application's layout owns and the rail
// never sees.
export const ItemRail: FC<PropsWithChildren> = ({ children }) => (
  <nav>
    <div className='px-1 min-[960px]:px-2'>{children}</div>
  </nav>
);
```
