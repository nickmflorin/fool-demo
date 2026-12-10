---
description:
  'No module under @ui/base imports intlayer, react-intlayer or an @intlayer/* package; a component
  takes its copy and locale as props, and localization code lives in the consumer or a satellite'
paths:
  - 'ui/base/**/*.<js-ts>'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.dependencies', 'architecture.boundaries']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/workspaces/ui/base/localization-library-independence.md -->

# The Shared UI Package Depends on No Localization Library

- **No module under `ui/base/` imports from `intlayer`, `react-intlayer` or an `@intlayer/*`
  package.**
- **A `@ui/base` component takes its copy from its consumer, as props typed `string` or `ReactNode`,
  and takes the locale as a prop where it formats by one.**
- **Code that reads the localization library is written in the frontend that needs it, or in a
  satellite UI package that depends on both `@ui/base` and the library**, per
  `docs/wiki/practices/monorepo/structure/packages/ui/contract.md`. In a frontend, domain-free
  localization sits in `lib/<module>/` and its React-aware counterpart in `ui/`, per
  `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`.
- **`ui/base/package.json` declares no dependency on the library**, per
  `.rule-library/workspaces/ui/base/localization-library-independence/localization-library-dependencies.md`,
  **and `ui/base/` gains no content dictionary**, per
  `.rule-library/code-quality/react/content-dictionaries.md`.

## No Localization Import Reaches the Shared Package

```tsx
// Disallowed, in ui/base/src/components/feedback/EmptyState.tsx: the component reads a dictionary
// and the locale, so every consumer compiles the library and carries the package's copy.
import { useIntlayer, useLocale } from 'react-intlayer';

export const EmptyState: FC<EmptyStateProps> = ({ itemCount }) => {
  const content = useIntlayer('empty-state');
  const { locale } = useLocale();
  return <p>{content.noItems({ count: itemCount.toLocaleString(locale) })}</p>;
};

// Correct, in the same file: the copy and the locale arrive as props, so the component renders
// without the library.
export const EmptyState: FC<EmptyStateProps> = ({ itemCount, locale, message }) => (
  <p>
    {message} ({itemCount.toLocaleString(locale)})
  </p>
);
```

## What Still Imports the Library

<!-- transitional: ui-base-localization-library-independence
     refresh: a module named here drops its last import of the library, or an export named here leaves the manifest
     expires: @ui/base declares no dependency on intlayer, react-intlayer or an @intlayer/* package and no module in it imports one
     then: delete this section -->

> **Transitional.** The modules and exports below still carry the library, and each is legacy
> awaiting extraction rather than precedent.

`ui/base/package.json`'s `./i18n`, `./i18n/config`, `./components/localization` and
`./components/files` exports reach these modules, which import the library:

- `src/components/files/FileSizeText.tsx`
- `src/components/localization/Time.tsx`
- `src/components/localization/locale-switcher.tsx`
- `src/i18n/config/config.ts`
- `src/i18n/locale-switcher.content.ts`, the package's one dictionary
- `src/i18n/localize-path.ts`
- `src/i18n/localize-to.ts`
- `src/i18n/use-localized-navigate.ts`

Three requirements hold the list until it empties:

- **No new module or export joins the list.**
- **A listed module leaves when a change already edits it, never in a sweep**, for the frontend that
  renders it or a satellite that depends on both.
- **The specs beside these modules leave with them, and `vitest.setup.ts` drops its mocks of
  `intlayer` and `react-intlayer` once no listed module remains.**

<!-- /transitional -->

## Applying the Convention

- `larder/no-intlayer-dependency` reports each import of `intlayer`, `react-intlayer` or an
  `@intlayer/*` package in a `.ts` or `.tsx` file under `ui/base/src/` or `ui/base/tests/`, and
  review holds the rest.
- `yarn docs:transitional:check` reports the region above once its condition arrives.
