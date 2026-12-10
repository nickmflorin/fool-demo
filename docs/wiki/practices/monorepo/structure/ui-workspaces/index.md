# UI Workspaces

This module sets the folder vocabulary a workspace uses when it renders something: what
`components/`, `features/` and `lib/` mean, what one feature folder holds, and which features may
import which.

## Sections

1. [UI Folders](./folders.md): A UI workspace splits its sources on whether a module names a domain,
   and the import direction between the three folders runs one way
2. [Feature Anatomy](./features.md): What one feature folder holds (its components, its suite, its
   stories, its sub-features, and the index that is its public surface)
3. [Feature Imports](./feature-imports.md): No two features import each other, so the graph of
   features has no cycle, with a feature that holds sub-features counted apart from each of them

## Content

This module exists because two sub-types share one vocabulary. A `frontend` and a `ui` both render,
both group primitives, and both file a domain's UI under `features/<domain>/`, so stating the
vocabulary under either category would make the other read it as somebody else's rule.

The pages in this module bind every workspace of either sub-type that uses the vocabulary. The auth
theme is the one UI workspace those pages do not reach: Themekit dictates its layout, and a rule
that a framework overrides is not a rule that workspace follows.

### What Belongs Here

This module holds every convention that means the same thing whether the workspace ships components
to other workspaces or renders an application.

### What Does Not

Four neighboring subjects are settled on other pages:

| Not this                                          | It goes here instead                                              |
| ------------------------------------------------- | ----------------------------------------------------------------- |
| `domain/` and `server/`, which need a server half | [Frontend Source Layout](../apps/frontend/layout.md)              |
| What React Router decides about a frontend        | [React Router Frontends](../apps/frontend/react-router.md)        |
| Where a workspace's sources root                  | [Workspace Contents](../layout.md)                                |
| What a package may know about its host            | [Zones of Responsibility](../packages/zones-of-responsibility.md) |
