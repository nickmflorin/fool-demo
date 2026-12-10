---
description:
  'Class lists, variant sets and tokens that more than one module of a UI package reads live in a
  style.ts or style/ module beside their readers, or in src/style/ for the whole package, never in
  lib/'
paths:
  - 'ui/base/src/**/*.ts'
  - 'ui/base/src/**/*.tsx'
  - 'ui/navigation/src/**/*.ts'
  - 'ui/navigation/src/**/*.tsx'
  - 'ui/scanner/src/**/*.ts'
  - 'ui/scanner/src/**/*.tsx'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.placement']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/packages/ui/style-modules.md -->

# Style Modules

A reusable UI package declares the styling that more than one of its modules reads in a style
module, and never in `lib/` or in a constant exported from one component's file. This governs the
workspaces of the `ui` sub-type: a frontend holds no styling that cuts across components, because
anything several components share lives in the UI package they import.

- **A class list, a variant set or a token that more than one module reads is a style module's.** A
  focus ring, a press state and the `cva` set a component and its siblings read are the cases.
- **The module sits as near its readers as they allow.**
- **Where the readers are in one component folder, the module is that folder's `style.ts`, or its
  `style/` folder once it holds more than one subject.**
- **Where the readers are in several component folders, the module is `src/style/`, which the
  package exports as `<package>/style`.**
- **A class list one module reads stays inline in that module**, per
  `docs/wiki/practices/code-quality/react/class-name-abstraction.md`.
- **A class list that several modules put on the same kind of element is still a component.**
- **The style module holds only a treatment that crosses element types or components, such as a ring
  any control can wear.**
- **A style module is named for its subject**: `focus.ts` and `press.ts`, never `utils.ts` or
  `constants.ts`.
- **A style module's constants are PascalCase.**
- **A barrel re-exports exactly the constants the package exposes.**
- **A module in the package imports the style file, never the barrel.**
- **A frontend imports the package's `style` export.**
- **`lib/` holds no class list, variant or token**, per
  `docs/wiki/practices/monorepo/structure/ui-workspaces/folders.md`.

```text
Correct: the ring crosses element types, so one module of the package declares it.
  src/style/focus.ts                   export const FocusRing = '...'
  src/components/buttons/Button.tsx    imports it from '../../style/focus'
  src/components/menus/MenuItem.tsx    imports it from '../../style/focus'

Disallowed: the same constant filed in lib/, or exported from one component for the others.
  src/lib/focus-classes.ts
  src/components/buttons/Button.tsx    export const ButtonFocusClasses, read by MenuItem.tsx
```

```text
Correct: two inputs read one variant set, so it sits in a style module in their folder.
  src/components/input/style.ts        export const FieldSurfaceVariants = cva('...')
  src/components/input/TextField.tsx   reads it
  src/components/input/SelectField.tsx reads it

Disallowed: the variant set is declared in one field and imported by the other.
  src/components/input/TextField.tsx   export const FieldSurfaceVariants = cva('...')
  src/components/input/SelectField.tsx imports it from './TextField'
```
