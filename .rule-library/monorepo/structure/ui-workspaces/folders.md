---
description:
  "A UI workspace splits its sources on whether a module names a domain: components/ holds what
  names none, features/<domain>/ holds one domain's UI, and lib/ holds what renders nothing"
paths:
  - 'ui/base/src/**'
  - 'ui/navigation/src/**'
  - 'ui/scanner/src/**'
  - '<react-router-app>/app/**'
select:
  acts: ['design-document']
enforcement:
  - type: 'tool'
    by: ['eslint:no-restricted-imports']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.placement']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/ui-workspaces/folders.md -->

# UI Folders

A UI workspace splits its sources on one question: **does the module name a domain?**

- **A module that would still make sense with every domain word removed is a primitive and lives in
  `components/`, grouped by the kind of thing it is.**
- **A module bound to one domain (an item, a session, a conversation) lives in
  `features/<domain>/`.**
- **Code that renders nothing and styles nothing lives in `lib/`.**
- **A UI package's styling that more than one of its modules reads lives in its `style/` folder or a
  `style.ts` beside the readers**, per
  `docs/wiki/practices/monorepo/structure/packages/ui/style-modules.md`.
- The three folders mean the same thing in a frontend and in a UI package. What only a frontend has,
  `domain/`, `server/` and `ui/`, is
  `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`.
- The sources root is the only difference between workspaces;
  `docs/wiki/practices/monorepo/structure/layout.md` names which root at `app/` rather than `src/`.
- `@ui/base` alone holds a fourth folder, `src/shadcn/`, the generated layer, which sits outside the
  split, per `docs/wiki/practices/workspaces/ui/base/generated-components.md`.

```text
<sources>/
├── components/                    # domain-free primitives, one folder per kind
│   ├── buttons/
│   └── structural/
├── features/                      # one folder per domain
│   └── sessions/
└── lib/                           # utilities, with no styling of their own
```

## The Placement Test

Remove the domain's name from the module and read it again. If it still says something true and
useful, it is a primitive.

- **A piece a feature needs that passes the test is extracted into `components/` rather than kept
  inside the feature.**

```text
Correct: a divider says nothing about any domain.
  components/structural/SectionDivider.tsx

Correct: a row with a session's date, item and length is about sessions.
  features/sessions/components/cards/SessionRow.tsx

Disallowed: a domain's UI filed under components/, where the next primitive can import it.
  components/sessions/SessionRow.tsx
```

## Which Workspace a Primitive Belongs To

- **The shared UI package holds the design system and the primitives that have moved into it.** When
  a component moves up is `docs/wiki/practices/ui/components/graduation.md`, and this rule sets no
  trigger of its own.
- **An application's own `components/` holds the primitives that have not moved up, and what is
  bound to the application: its page frames, its shells, the composites its routes are built from.**
- **A primitive the package holds is never copied down into an application.**
- **`features/<domain>/components/` is decided by the placement test first: a component that names a
  domain is a feature's whichever workspace it sits in, and only a domain-free one is filed by where
  it lives.**

```text
Correct: the package holds the Button; the application holds its own frame, which names the app.
  <ui-package>/src/components/buttons/Button.tsx
  <app>/app/components/layout/KitchenAppShell.tsx

Disallowed: a second copy of the package's Button in an application.
  <app>/app/components/buttons/Button.tsx
```

## The Import Direction Is One-Way

- **A feature imports from `components/` and `lib/`.**
- **Nothing in `components/` or `lib/` imports from a feature.**
- Every other edge in a frontend, the routes' included, is
  `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`.
- In `ui/base`, every file under `src/` outside `src/features/` carries a `no-restricted-imports`
  pattern in `ui/base/eslint.config.mjs` refusing a relative import of `features/`, composed through
  `constructRestrictedImportsRule` so the repository-wide patterns stay in force. A workspace whose
  config does not yet carry the pattern is held to the direction by this rule and by review.

```typescript
// Correct: the feature builds on the primitive.
import { SectionDivider } from '../../../../components/structural/SectionDivider';

// src/components/structural/SectionHeader.tsx
// Correct: the primitive builds on another primitive, so it stays domain-free.
import { SectionDivider } from './SectionDivider';

// Disallowed: the primitive reaches into a domain.
import { SessionChips } from '../../features/sessions/components/SessionChips';
```

## Lib Holds What Renders Nothing and Styles Nothing

- **`lib/` holds functions and types with no opinion about how anything looks: merging the classes a
  caller supplies, reading a React node, building an href.**
- **A class list, a design token, a component's styling or a piece of UI behavior is never declared
  there.**
- **Such a declaration belongs to the component that applies it, in `components/` or
  `features/<domain>/`.**
- **A module in `lib/` is a folder named for its subject in hyphen-case (`localization`, `ui`, never
  `<thing>-utils`), holding the members
  `docs/wiki/practices/code-quality/code-organization/modularization.md` fixes, except that a UI
  package's specs for it sit in the suite at the package root.**
- **A consumer inside the workspace imports the concrete file, never the barrel**
  (`docs/wiki/practices/code-quality/code-organization/browser-bundle-imports.md`). How the module's
  own imports are written is
  `docs/wiki/practices/code-quality/code-organization/relative-imports.md`.

```typescript
// src/lib/ui/util.ts
// Correct: a utility that merges whatever classes the caller hands it and states none of its own.
export const mergeClasses = (...inputs: ClassValue[]): string => merge(clsx(inputs));

// Disallowed: a class list is a component's styling, filed where every module can import it.
export const CardSurfaceClasses = 'rounded-xl border bg-card shadow-sm';
```
