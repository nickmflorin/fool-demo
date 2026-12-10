<!-- Rule-sync: 084f87b41c1e -->

# The Shared UI Package Depends on No Localization Library

This page argues why `@ui/base` imports nothing from `intlayer`, `react-intlayer` or an
`@intlayer/*` package, declares no dependency on any of them and gains no content dictionary, where
localization code goes instead, and which modules still carry the library.

## Content

`@ui/base` is compiled from source by every frontend, so a library it imports is a library each of
them compiles against, and a dictionary it ships is copy each of them carries. Localization is the
application's:
[Zones of Responsibility](../../../monorepo/structure/packages/zones-of-responsibility.md) places
product wording, labels and the locales they are written in with the consumer, because the
dictionary and its locales are the application's. A package that reads its own dictionary has taken
that decision back, and a package that imports the library has fixed which localization runtime
every consumer runs, including a consumer with no localization at all.

The cost shows up in the package itself. A component that calls `useIntlayer` or `useLocale` cannot
render outside the library's provider, so every spec and story of it stands one up or mocks the
library first, and the package's test setup ends up mocking both packages for every suite. Its copy
is also out of reach of the frontend's own dictionary, so the frontend cannot reword it, translate
it into a locale the package never listed, or keep it beside the rest of its copy.
[UI Packages](../../../monorepo/structure/packages/ui/contract.md) already names an i18n runtime as
one of the libraries the hub may not take, which is why a satellite exists for it.

### What the Package Leaves Out

No module under `ui/base/` imports from `intlayer`, `react-intlayer` or an `@intlayer/*` package,
`ui/base/package.json` declares no dependency on any of them in any block, and `ui/base/` gains no
`*.content.ts` dictionary. A `@ui/base` component takes its copy from its consumer as props typed
`string` or `ReactNode`, and takes the locale as a prop where it formats by one, the way
[The Shared UI Package Depends on No Router](./router-independence.md) has the router's answer
arrive as props. Code that reads the library is written in the frontend that needs it, or in a
satellite UI package that depends on both `@ui/base` and the library. In a frontend, domain-free
localization sits in `lib/<module>/` and its React-aware counterpart in `ui/`, as
[Frontend Source Layout](../../../monorepo/structure/apps/frontend/layout.md) places them.

The import, the manifest declaration and the dictionary are three constructs, and each is stated by
a rule of its own and argued in a section of this page:

| Rule                                                                                     | Section                                                                                                 |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `workspaces/ui/base/localization-library-independence`                                   | [No Localization Import Reaches the Shared Package](#no-localization-import-reaches-the-shared-package) |
| `workspaces/ui/base/localization-library-independence/localization-library-dependencies` | [The Manifest Declares No Localization Library](#the-manifest-declares-no-localization-library)         |
| `code-quality/react/content-dictionaries`                                                | [A New Dictionary Goes to the Frontend](#a-new-dictionary-goes-to-the-frontend)                         |

### No Localization Import Reaches the Shared Package

The import is what compiles every consumer against the library. A component under `ui/base/` that
reads a dictionary or the locale therefore takes the copy and the locale as props instead, and a
component above it, in a workspace that declares the library, reads them:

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

### The Manifest Declares No Localization Library

<!-- Rule-sync: f4918f85fead workspaces/ui/base/localization-library-independence/localization-library-dependencies -->

A declaration is what makes every consumer install the library. A peer dependency asks each frontend
that renders `@ui/base` to provide it, whether that frontend localizes or not, and a development
dependency keeps the library resolvable inside the package, so an import of it compiles there
unnoticed. The workspace whose code reads the library declares it instead: the frontend that needs
it, or a satellite UI package that depends on both.

```json
// Disallowed, in ui/base/package.json: the peer dependency makes every consumer install the
// library, whether it localizes or not.
{
  "peerDependencies": {
    "react-intlayer": "catalog:"
  }
}
```

```json
// Correct, in apps/storefront/package.json: the frontend that reads the library declares it.
{
  "dependencies": {
    "react-intlayer": "catalog:"
  }
}
```

<!-- transitional: ui-base-localization-library-independence
     refresh: a dependency block of ui/base/package.json drops intlayer or react-intlayer
     expires: @ui/base declares no dependency on intlayer, react-intlayer or an @intlayer/* package and no module in it imports one
     then: delete this region -->

> **Transitional.** The manifest declarations below still carry the library, and each is legacy
> awaiting extraction rather than precedent.

`ui/base/package.json` declares `intlayer` and `react-intlayer` each as a peer dependency and as a
development dependency, for the modules
[What Still Imports the Library](#what-still-imports-the-library) lists. No new declaration joins
them, and a declaration leaves once no listed module imports its package.

<!-- /transitional -->

### A New Dictionary Goes to the Frontend

A dictionary is the library's construct as much as an import is, so the package gains none, and
[Content Dictionaries](../../../code-quality/react/content-dictionaries.md) states that requirement
beside the rest of where a dictionary sits. The copy a new component needs is written in the
frontend's own dictionary, and the frontend passes it down. Content Dictionaries still places the
dictionary `@ui/base` already has, and every other UI package's, until it leaves.

### What Still Imports the Library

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

No new module or export joins the list. Each listed module leaves for the frontend that renders it,
or a satellite that depends on both, when a change already edits it and never in a sweep, as
[Change Scope](../../../workflow/change-scope.md#existing-code-and-prose-convert-when-a-change-edits-them-never-in-a-sweep)
sets out. The specs beside these modules leave with them, and `vitest.setup.ts` drops its mocks of
`intlayer` and `react-intlayer` once no listed module remains.

<!-- /transitional -->

### Applying the Convention

The convention governs every new module and every module already being edited.
`larder/no-intlayer-dependency` reports each import of `intlayer`, `react-intlayer` or an
`@intlayer/*` package from a `.ts` or `.tsx` module under `ui/base/src/` or `ui/base/tests/`, no
lint reads the manifest's dependency blocks, `yarn docs:transitional:check` reports the transitional
regions on this page once their condition arrives, and review holds the rest.
