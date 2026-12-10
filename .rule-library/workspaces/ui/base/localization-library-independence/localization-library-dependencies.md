---
description:
  '@ui/base declares no dependency on intlayer, react-intlayer or an @intlayer/* package in any
  block of its manifest; the frontend or satellite that reads the library declares it'
paths:
  - 'ui/base/package.json'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.dependencies']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/workspaces/ui/base/localization-library-independence.md -->

# The Shared UI Package Declares No Localization Library

- **`ui/base/package.json` declares no dependency on `intlayer`, `react-intlayer` or an
  `@intlayer/*` package in any block**: `dependencies`, `peerDependencies`, `devDependencies` or
  `optionalDependencies`.
- **The workspace whose code reads the library declares it**: the frontend that needs it, or a
  satellite UI package that depends on both `@ui/base` and the library, per
  `.rule-library/workspaces/ui/base/localization-library-independence.md`.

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

## What Still Declares the Library

<!-- transitional: ui-base-localization-library-independence
     refresh: a dependency block of ui/base/package.json drops intlayer or react-intlayer
     expires: @ui/base declares no dependency on intlayer, react-intlayer or an @intlayer/* package and no module in it imports one
     then: delete this section -->

> **Transitional.** The manifest declarations below still carry the library, and each is legacy
> awaiting extraction rather than precedent.

`ui/base/package.json` declares `intlayer` and `react-intlayer` each as a peer dependency and as a
development dependency, for the modules
`.rule-library/workspaces/ui/base/localization-library-independence.md` lists.

- **No new declaration joins them.**
- **A declaration leaves once no listed module imports its package.**

<!-- /transitional -->

## Applying the Convention

- **No lint reads the manifest's dependency blocks, so review holds this rule.**
- `yarn docs:transitional:check` reports the region above once its condition arrives.
