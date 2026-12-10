<!-- Rule-sync: c779952c0453 -->

# UI Folders

This page argues why a UI workspace splits its sources into `components/`, `features/` and `lib/`,
what decides which one a module belongs in, and why the imports between them run one way.

## The Split Is One Question

A UI workspace splits its sources on one question: **does the module name a domain?** A module that
would still make sense with every domain word removed from it is a primitive and lives in
`components/`, grouped by the kind of thing it is. A module bound to one domain — an item, a
session, a conversation — lives in `features/<domain>/`. Code that renders nothing and styles
nothing lives in `lib/`. The styling that more than one module of a UI package reads has a home of
its own, a `style/` folder or a `style.ts` beside its readers, which
[Style Modules](../packages/ui/style-modules.md) argues.

```text
<sources>/
├── components/                    # domain-free primitives, one folder per kind
│   ├── buttons/
│   └── structural/
├── features/                      # one folder per domain
│   └── sessions/
└── lib/                           # utilities, with no styling of their own
```

The three folders mean the same thing in a frontend and in a UI package, which is why this page sits
above both rather than inside either. What only a frontend has — `domain/` and `server/`, which
exist because an application runs a server, and `ui/`, its React-aware contracts — is
[Frontend Source Layout](../apps/frontend/layout.md). The sources root differs by workspace and
nothing else does; [Workspace Contents](../layout.md) names which workspaces root at `app/` rather
than `src/`.

`@ui/base` alone holds a fourth folder beside `components/`, `features/` and `lib/`: `src/shadcn/`,
the generated layer, which sits outside the three-folder split.
[Generated Components](../../../workspaces/ui/base/generated-components.md) argues the layer, and
why it is this package's alone.

## The Placement Test

Remove the domain's name from the module and read it again. If it still says something true and
useful, it is a primitive:

```text
Correct: a divider says nothing about any domain.
  components/structural/SectionDivider.tsx

Correct: a row with a session's date, item and length is about sessions.
  features/sessions/components/cards/SessionRow.tsx

Disallowed: a domain's UI filed under components/, where the next primitive can import it.
  components/sessions/SessionRow.tsx
```

The test is subtractive because the alternative — asking whether a module _feels_ reusable — has no
answer until a second consumer exists, and by then the module is already filed. Reading the name
without its domain gives an answer on the day the file is created.

A domain's module is built from primitives, so a piece a feature needs that passes the placement
test is extracted into `components/` rather than kept inside the feature, where no other domain
could reach it.

## Which Workspace a Primitive Belongs To

A frontend's `components/` and the shared UI package's `components/` hold the same kind of thing —
domain-free primitives, grouped by kind — and differ only in where they live. The package holds the
design system and the primitives that have moved into it; an application's own `components/` holds
the primitives that have not moved up, and what is bound to the application: its page frames, its
shells, the composites its routes are built from. When a component moves into the package is
[Graduating a Component](../../../ui/components/graduation.md), which this page leaves to it. A
primitive the package holds is never copied down into an application.

```text
Correct: the package holds the Button; the application holds its own frame, which names the app.
  <ui-package>/src/components/buttons/Button.tsx
  <app>/app/components/layout/KitchenAppShell.tsx

Disallowed: a second copy of the package's Button in an application.
  <app>/app/components/buttons/Button.tsx
```

A primitive copied down drifts the first time one copy is edited, and the application's copy is then
the one its screens render while the package's improves without them. An application's frame names
the application, so it stays with the application that renders it.

`features/<domain>/components/` is a third place, and the placement test decides it before the
question of workspace arises: a component that names a domain is a feature's whichever workspace it
sits in, and only a domain-free one is filed by where it lives.

## The Import Direction Is One-Way

A feature imports from `components/` and `lib/`. Nothing in `components/` or `lib/` imports from a
feature. Every other edge in a frontend, the routes' included, is
[Frontend Source Layout](../apps/frontend/layout.md).

```typescript
// src/components/structural/SectionHeader.tsx
// Correct: the primitive builds on another primitive, so it stays domain-free.
import { SectionDivider } from './SectionDivider';

// Disallowed: the primitive reaches into a domain.
import { SessionChips } from '../../features/sessions/components/SessionChips';
```

The direction is what keeps the split from decaying. A primitive that reaches into a domain is no
longer domain-free, so the next domain that uses it inherits the first one's concepts — and nothing
reports that, because the import compiles and the component renders. The decay is only visible
later, when a third domain needs the primitive and finds a second domain's vocabulary inside it.

`ui/base/eslint.config.mjs` enforces the direction in the shared UI package: every file under `src/`
outside `src/features/` carries a `no-restricted-imports` pattern refusing a relative import of
`features/`, composed through `constructRestrictedImportsRule` so the repository-wide patterns stay
in force. A workspace whose config does not carry the pattern is held to the direction by this page
and by the review that reads it.

## Lib Holds What Renders Nothing and Styles Nothing

`lib/` holds functions and types with no opinion about how anything looks: merging the classes a
caller supplies, reading a React node, building an href. A class list, a design token, a component's
styling or a piece of UI behavior is never declared there. It belongs to the component that applies
it, in `components/` or `features/<domain>/`.

```typescript
// src/lib/ui/util.ts
// Correct: a utility that merges whatever classes the caller hands it and states none of its own.
export const mergeClasses = (...inputs: ClassValue[]): string => merge(clsx(inputs));

// Disallowed: a class list is a component's styling, filed where every module can import it.
export const CardSurfaceClasses = 'rounded-xl border bg-card shadow-sm';
```

A class list in `lib/` is reachable from every module in the workspace, so the component that owns
the styling stops being the thing that decides it. Two components then apply the same constant and
neither can change it, which is the opposite of what extracting it was meant to buy.

A module in `lib/` is a folder named for its subject in hyphen-case — `localization`, `ui`, never
`<thing>-utils` — holding the members
[Modularization](../../../code-quality/code-organization/modularization.md) fixes, except that a UI
package's specs for it sit in the suite at the package root.

A consumer inside the workspace imports the concrete file, never the module's `index.ts`, per
[Browser Bundle Imports](../../../code-quality/code-organization/browser-bundle-imports.md), and how
the module's own imports are written is
[Relative Imports](../../../code-quality/code-organization/relative-imports.md).

## Applying the Convention

A group that predates the split and is bound to a domain moves into `features/<domain>/` as
[Change Scope](../../../workflow/change-scope.md#existing-code-and-prose-convert-when-a-change-edits-them-never-in-a-sweep)
sets out.
