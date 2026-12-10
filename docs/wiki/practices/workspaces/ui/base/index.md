# @ui/base

This module holds what is left to say about `@ui/base`, the shared React package under `ui/base`,
once the rules it shares with every UI package are stated elsewhere.

## Sections

1. [Generated Components Live Only in `@ui/base`](./generated-components.md): the one workspace the
   shadcn CLI writes into, with where its components live, when one is vendored and edited in place
   or owned behind a placeholder, and how a group re-exports or wraps them
2. [React 19 Is the Surface, and the Themekit Theme Is the Exception](./react-versions.md): why the
   package is written to React 19 although the login theme compiles it under React 18, and why a
   piece the theme needs is a primitive that uses no API React 18 lacks, reading a context with
   `useContext` rather than `use`
3. [The Shared UI Package Depends on No Localization Library](./localization-library-independence.md):
   why `@ui/base` imports nothing from `intlayer`, `react-intlayer` or an `@intlayer/*` package,
   declares no dependency on any of them and gains no dictionary, where its copy and localization
   code go instead, and which modules still carry the library
4. [The Shared UI Package Depends on No Router](./router-independence.md): why `@ui/base` imports
   nothing from `react-router` and declares no dependency on it, where a component that reads the
   router goes instead, and which modules still carry the import
5. [The Shared UI Package Holds No Auth Code](./auth-independence.md): why `@ui/base` holds no auth
   code, exports no auth subpath and declares no dependency for auth, where auth code goes instead,
   and which modules still carry it

## Structure

Pages at this level are `[convention].md`, one per convention the shared package follows that the
rest of the monorepo does not. A convention earns a page when it decides something a reader of the
code cannot infer from it, and it leaves this module as soon as a second workspace follows it too.

## Content

How the package splits its sources, what one feature folder holds, and why it sizes itself against a
container rather than the window all bind every UI package, so they live in
[UI Workspaces](../../../monorepo/structure/ui-workspaces/index.md) and
[UI Packages](../../../monorepo/structure/packages/ui/contract.md).

What stays in this module follows from who compiles this package in particular. Each consumer
compiles it with the React that consumer pins, and the login theme pins React 18, so which modules
the theme may import is this package's to state.

### What Belongs Here

This module holds each convention that binds `@ui/base` and no other UI package.

### What Does Not

Four neighboring subjects are settled on other pages:

| Not this                                      | It goes here instead                                                                       |
| --------------------------------------------- | ------------------------------------------------------------------------------------------ |
| How the package splits its sources            | [UI Folders](../../../monorepo/structure/ui-workspaces/folders.md)                         |
| What one feature folder holds                 | [Feature Anatomy](../../../monorepo/structure/ui-workspaces/features.md)                   |
| Why a UI package reads its container          | [UI Packages](../../../monorepo/structure/packages/ui/contract.md)                         |
| What a shared package may know about its host | [Zones of Responsibility](../../../monorepo/structure/packages/zones-of-responsibility.md) |
