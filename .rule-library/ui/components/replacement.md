---
description:
  'A rebuilt component keeps its name and export path; the one it replaces moves to a temporary
  legacy subpath and is deprecated in the change that builds its replacement'
paths:
  - 'ui/*/src/components/**/*.{ts,tsx}'
  - 'ui/*/package.json'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.components', 'simplicity.naming']
  - type: 'hold'
    severity: 'warn'
    when: 'rebuilding, replacing or duplicating a component that overlaps one that already exists'
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/components/replacement.md -->

# Replacing a Component Under Its Own Name

- **A shared component that is rebuilt rather than edited in place keeps its name and its export
  path for the replacement.**
- **The component being replaced moves to a temporary `legacy` subpath, and its call sites migrate
  to the replacement one at a time.**
- **Never give the replacement a new name or a versioned folder.**

```typescript
// Correct: the replacement takes the permanent path and the name, and the old one is named legacy.
import { Notice } from '@ui/base/components/feedback';
import { Notice as LegacyNotice } from '@ui/base/components/feedback/legacy';

// Disallowed: a second name, which every migrated call site has to change again once the old one
// is deleted.
import { NoticeV2 } from '@ui/base/components/feedback';
import { Notice } from '@ui/base/components/feedback-v2';
```

## The Legacy Component Moves Into a Folder of Its Own

- **The component being replaced moves into a `legacy/` folder inside its group, with its own index,
  exported as `./components/<group>/legacy`.**
- **Deleting the folder and its export is the whole of retiring it.**

```text
src/components/feedback/
├── index.ts          # ./components/feedback: the replacement and everything not replaced
├── Notice.tsx        # the replacement
└── legacy/
    ├── index.ts      # ./components/feedback/legacy
    └── Notice.tsx    # the component being replaced
```

- **Only an export whose name collides moves: the replaced component, its props type and anything
  named for it go under `legacy`, and everything else in the group stays at the permanent path from
  the first commit.**

```typescript
// Correct: the group's other exports never move, because nothing replaces them.
import { SearchEmpty } from '@ui/base/components/feedback';
import { Notice } from '@ui/base/components/feedback/legacy';

// Disallowed: an export nothing replaces, moved under legacy beside the one that is.
import { Notice, SearchEmpty } from '@ui/base/components/feedback/legacy';
```

## The Legacy Component Is Deprecated When Its Replacement Exists

The change that builds the replacement does all of the following, and not before:

- **Marks each legacy export `@deprecated`, naming the replacement.**
- **Adds the `legacy` subpath to the `larder/no-deprecated-imports` entry of every workspace that
  imports it, grandfathering the rule through `withGrandfatheredRules` in each workspace that does
  not already, so each remaining import is reported as migration debt.**
- **A legacy subpath that exists before its replacement is not deprecated yet.**

What new code does with a deprecated declaration is
`docs/wiki/practices/code-quality/deprecated-apis.md`.

```tsx
// Correct: the tag names the replacement, which the same change built.
/**
 * Renders a notice whose tone is baked into its variant.
 *
 * @deprecated Use the `Notice` in `@ui/base/components/feedback`.
 */
export const Notice: FC<NoticeProps> = props => {
  /* ... */
};

// Disallowed: the tag lands before the replacement, so it names a component nothing exports.
/**
 * Renders a notice whose tone is baked into its variant.
 *
 * @deprecated Use the new `Notice`, once it lands.
 */
export const Notice: FC<NoticeProps> = props => {
  /* ... */
};
```

- **The migration ends by deleting `legacy/`, its export and every workspace's entry for it, once a
  search for the subpath returns nothing.**
