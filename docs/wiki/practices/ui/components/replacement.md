<!-- Rule-sync: 9e16f69c28bc -->

# Replacing a Component Under Its Own Name

This page argues how a shared component is replaced when it is rebuilt rather than edited in place:
which name and which export path the replacement takes, where the component it replaces waits while
its call sites migrate, and when that component is marked deprecated. The rule does not reach a test
file: a `*.test.*` or `*.spec.*` file is outside it.

## The Replacement Keeps the Name

A rebuilt component keeps its name and its export path, and the component it replaces moves aside.
The alternative, a `NoticeV2` or a `feedback-v2/` folder beside the original, looks cheaper because
nothing existing moves, and costs more over the migration: every call site that adopts the versioned
name has to change its import a second time once the original is deleted and the replacement is
renamed back, so the migration is done twice and the second pass touches only the call sites that
already did the work.

Moving the old component instead puts the one rename where it costs nothing. A call site migrating
to the replacement changes its props anyway, so changing its import in the same edit is free, and
nothing that has migrated moves again.

```typescript
// Correct: the replacement takes the permanent path and the name, and the old one is named legacy.
import { Notice } from '@ui/base/components/feedback';
import { Notice as LegacyNotice } from '@ui/base/components/feedback/legacy';

// Disallowed: a second name, which every migrated call site has to change again once the old one
// is deleted and the replacement is renamed back.
import { Notice as LegacyNotice, NoticeV2 } from '@ui/base/components/feedback';

// Disallowed: a versioned folder, which every migrated call site has to leave again once the old
// folder is deleted and the replacement moves back to the permanent path.
import { Notice as LegacyNotice } from '@ui/base/components/feedback';
import { Notice } from '@ui/base/components/feedback-v2';
```

## The Legacy Component Waits in a Folder of Its Own

The component being replaced moves into a `legacy/` folder inside its group, with its own index,
exported as `./components/<group>/legacy`. A folder of its own makes retiring it one deletion (the
folder and its export) rather than a search for the files that belonged to it, and the subpath makes
the remaining migration one search for the import.

```text
src/components/feedback/
├── index.ts          # ./components/feedback: the replacement and everything not replaced
├── Notice.tsx        # the replacement
└── legacy/
    ├── index.ts      # ./components/feedback/legacy
    └── Notice.tsx    # the component being replaced
```

Only an export whose name collides moves. One module cannot export two components of one name, so
the replaced component, its props type and anything named for it have to go somewhere else; every
other export in the group is replaced by nothing, and moving it would send its call sites through a
migration with no destination.

```typescript
// Correct: the group's other exports never move, because nothing replaces them.
import { SearchEmpty } from '@ui/base/components/feedback';
import { Notice } from '@ui/base/components/feedback/legacy';

// Disallowed: an export nothing replaces, moved under legacy beside the one that is.
import { Notice, SearchEmpty } from '@ui/base/components/feedback/legacy';
```

## Deprecation Waits for the Replacement

The legacy component is marked `@deprecated` in the change that builds its replacement, and not
before. A deprecation tag names the replacement new code is to use, and
[Deprecated APIs](../../code-quality/deprecated-apis.md) holds new code to it, so a tag naming a
component that does not exist yet sends that code nowhere. A `larder/no-deprecated-imports` report
has the same problem: the change that creates the `legacy` subpath rewrites every importer onto it,
and a report on the subpath from that moment flags every one of those imports, on lines that change
touched, with nothing any of them could migrate to.

Once the replacement exists, the tag and the report arrive together: each legacy export gains a tag
naming it, and the subpath joins the `larder/no-deprecated-imports` entry of every workspace that
imports it, with the rule grandfathered through `withGrandfatheredRules` in each workspace that does
not already, so each remaining import is reported as migration debt and new code takes the
replacement.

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

The migration ends by deleting `legacy/`, its export and every workspace's entry for it, once a
search for the subpath returns nothing.
