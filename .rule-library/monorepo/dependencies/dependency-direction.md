---
description:
  'The workspace dependency graph flows one way — @larder/lib depends on no workspace outside
  tooling, and every other package may depend on it'
paths:
  - '**/package.json'
  - '**/yarn.config.cjs'
select:
  acts: ['plan', 'design-document']
  anticipates: ['packages/library/**']
  design-units: ['prose', 'code-block', 'table']
enforcement:
  - type: 'tool'
    by:
      - 'constraints'
      - 'eslint:no-restricted-imports'
      - 'eslint:larder/no-product-source-tooling-imports'
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.boundaries']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/dependencies/dependency-direction.md -->

# Dependency Direction

<!-- illustrative-names: @larder/adapters @larder/lib @larder/recipes -->

<!-- illustrative-paths: docs/wiki/reference/workspaces/packages/library/type-only-module.md
     packages/library packages/library/eslint.config.mjs -->

`docs/wiki/practices/monorepo/dependencies/single-version-policy.md` governs which **version** of a
dependency a workspace declares. This rule governs which dependencies it is allowed to declare at
all.

An edge in the workspace graph points from the more specific package to the more general one, and
never back. Resolve a cycle by moving the shared declaration down into a package both sides already
depend on, never by adding the reverse edge.

## `@larder/lib` Is the Root and Depends on No Product Workspace

`@larder/lib` (at `packages/library`) is the foundation package: framework-agnostic utilities with
no business-logic awareness.

- **Every other workspace may depend on it.**
- **It depends on no workspace outside `tooling/`, and that is an invariant rather than a current
  state of affairs.**
- **Every product workspace, `@larder/lib` included, declares tooling only as `devDependencies`, and
  only the toolchain (`@tooling/cspell`, `@tooling/tsconfig`, `@tooling/eslint`, `@tooling/testing`
  and `@tooling/prettier`).** The tooling declarations of `@larder/lib` are not exemptions of its
  own. The foundation check holds those declarations to that line, and
  `larder/no-product-source-tooling-imports` refuses a tooling import from a module under `src/` for
  every product workspace alike. Which of its files may import one is
  `docs/wiki/practices/monorepo/dependencies/tooling-layers.md`.

```json
// Correct: each is a devDependency, read by a tool and never imported under src/ or compiled into
// dist/.
{
  "devDependencies": {
    "@tooling/eslint": "workspace:*",
    "@tooling/tsconfig": "workspace:*",
    "@tooling/testing": "workspace:*",
    "@tooling/prettier": "workspace:*"
  }
}

// Disallowed: the same package in dependencies, which ships tooling with the product.
{
  "dependencies": {
    "@tooling/eslint": "workspace:*"
  }
}
```

```json
// Disallowed: @larder/lib sits below @larder/recipes, so this edge points the wrong way and makes
// the graph cyclic the moment recipes reaches for a foundation utility.
{
  "dependencies": {
    "@larder/recipes": "workspace:*"
  }
}
```

- **The same ban applies at the source level, whatever the manifest says.**

```typescript
// Disallowed: every one of these couples the foundation package to something above it.
import { ItemSchema } from '@larder/recipes/schemas';
import { cn } from '@ui/base/lib';
import { Provider } from '@larder/adapters/provider';
```

```typescript
// Correct: a foundation module reaches its siblings through the package's own alias, and reaches
// outward only for the runtime libraries the manifest declares.
import { DateTime } from 'luxon';

import { isFiniteNumber } from '~/primitives/numbers';
```

- **A utility that needs a monorepo import is not a foundation utility, and belongs in the package
  that owns the framework or business concern the import names, never in `@larder/lib` with the edge
  added to make it compile.**

## Checks Enforce It, at Different Layers

Each of the three checks catches something the others cannot:

| Layer    | Check                                                           | Catches                              |
| -------- | --------------------------------------------------------------- | ------------------------------------ |
| Manifest | `yarn constraints`, via `yarn.config.cjs`                       | A `workspace:*` entry in the package |
| Source   | `no-restricted-imports` in `packages/library/eslint.config.mjs` | An import no manifest entry declares |
| Emit     | `rootDir` on `@tooling/tsconfig/tsconfig.package.json`          | A relative path escaping the package |

An edge to another package fails first on that package's `workspace.dependents` list, per
`docs/wiki/practices/monorepo/dependencies/dependents.md`, which cannot admit `@larder/lib` without
closing a cycle. An edge to an app, which declares no list, fails on the foundation check, which
names this page in its failure:

```text
➤ @larder/lib is the root of the workspace dependency graph and may not depend on
  kitchen — see docs/wiki/practices/monorepo/dependencies/dependency-direction.md
```

- **`no-restricted-imports` is composed rather than assigned, so the repo-wide barrel ban survives
  alongside it.** This follows `docs/wiki/practices/monorepo/guardrails/eslint.md`.

```js
// Correct: the internal scopes are banned in the package's own sources and its suite, and the
// base restrictions are still in force because the rule is built rather than assigned.
{
  files: ['src/**/*.ts', 'tests/**/*.ts'],
  rules: {
    'no-restricted-imports': constructRestrictedImportsRule({
      patterns: [
        {
          group: ['@agents/*', '@capture/*', '@kitchen/*', '@cookbook/*', 'auth/*'],
          message: '...',
        },
        { message: '...', regex: '^@larder/(?!lib/types$)' },
      ],
    }),
  },
}

// Disallowed: the rule is assigned, so flat config replaces its options wholesale and the repo-wide
// barrel ban is deleted for this package.
{
  files: ['src/**/*.ts', 'tests/**/*.ts'],
  rules: {
    'no-restricted-imports': [
      'error',
      { patterns: [{ group: ['@agents/*', '@capture/*'], message: '...' }] },
    ],
  },
}
```

The `@larder` scope is a regular expression because it carries the one exemption:
`@larder/lib/types`, the package's own type-only subpath. A runtime module imports it by the
package's name, never through `~/types`. It is a self-reference with no runtime import, not an edge
to another workspace; the subpath is
`docs/wiki/reference/workspaces/packages/library/type-only-module.md`.

- **A runtime module imports `@larder/lib/types` by the package's name, never through `~/types`.**

The emit check comes from the shared package tsconfig: `rootDir` is `${configDir}/src`, so a
relative specifier climbing out of the package fails the build with `File is not under 'rootDir'`.

## Adding a Package Below an Existing One

- **A new workspace states its layer by what it depends on, before the first import is written.**
- **Where two packages both need a declaration, it moves down into a package they both already
  depend on, into `@larder/lib` when it is generic, and into the domain package that owns the
  concept when it is not.**
- **Never push a business-aware helper into `@larder/lib` to give two consumers a shared home.**
  Publish it from the package that owns the concept, and let the second consumer depend on that
  package.
