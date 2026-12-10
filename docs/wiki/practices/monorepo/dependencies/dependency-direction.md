<!-- Rule-sync: 69457a764c19 -->

# Dependency Direction

<!-- illustrative-names: @larder/adapters @larder/lib @larder/recipes -->

<!-- illustrative-paths: docs/wiki/reference/workspaces/packages/library/type-only-module.md
     packages/library packages/library/README.md packages/library/eslint.config.mjs -->

[Single Version Policy](./single-version-policy.md) governs which **version** of a dependency a
workspace declares. This page governs which dependencies it is allowed to declare at all.

An edge in the workspace graph points from the more specific package to the more general one, and
never back. A package acquires a dependency by being built on top of something, so the direction is
a property of the relationship rather than a convention anyone chose, which is why a cycle is never
resolved by adding the reverse edge. It is resolved by moving the shared declaration **down**, into
a package both sides already depend on.

## `@larder/lib` Is the Root and Depends on No Product Workspace

`@larder/lib`, at `packages/library`, is the foundation package: framework-agnostic utilities with
no business-logic awareness. Every other workspace may depend on it, and it depends on no workspace
outside `tooling/`.

Depending on no product workspace is an invariant rather than a description of where the package
currently stands. A foundation package acquires its value from having no upward edges at all: the
moment it depends on one thing above it, every consumer of the foundation inherits that thing, and
the graph has a cycle waiting for the first import in the other direction.

The tooling declarations of `@larder/lib` are not exemptions of its own. Every product workspace,
this one included, declares tooling only as `devDependencies`, and only the toolchain
(`@tooling/cspell`, `@tooling/tsconfig`, `@tooling/eslint`, `@tooling/testing` and
`@tooling/prettier`), and [Tooling Layers](./tooling-layers.md) draws which of its files may import
one:

```json
{
  "devDependencies": {
    "@tooling/eslint": "workspace:*",
    "@tooling/tsconfig": "workspace:*",
    "@tooling/testing": "workspace:*",
    "@tooling/prettier": "workspace:*"
  }
}
```

```json
// Disallowed: the same package in dependencies, which ships tooling with the product.
{
  "dependencies": {
    "@tooling/eslint": "workspace:*"
  }
}
```

None of these four packages is imported by a module under `src/`, and none reaches `dist/`. Each is
read by a tool rather than compiled into the package: `tsc` and ESLint read the first two as
configuration, the package's `prettier` script runs the `prettier-all` bin from `@tooling/prettier`,
and its runner config reads the test worker cap and the coverage scope from `@tooling/testing`. Each
of those sits at a layer beneath the dependency graph rather than inside it, which is the test the
product line holds every tooling declaration to, not a courtesy extended to tooling by name.

```json
// Disallowed: @larder/lib sits below @larder/recipes, so this edge points the wrong way and makes
// the graph cyclic the moment recipes reaches for a foundation utility.
{
  "dependencies": {
    "@larder/recipes": "workspace:*"
  }
}
```

The ban is on the coupling, not on the manifest entry, so it applies at the source level whatever
the manifest says:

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

### A Utility Needing a Monorepo Import Is Not a Foundation Utility

A monorepo import in a foundation utility is the diagnosis rather than the problem. A declaration
that has to name `@larder/recipes` knows about a behavioral concept; one that has to name `@ui/base`
knows about React. Either way the declaration has a framework or a business concept inside it, which
is the thing `packages/library/README.md` and the package's boundary exclude. It belongs in the
package that owns that concern, and adding the edge to make it compile is how the boundary stops
being one.

## Checks Enforce It, at Different Layers

Each of the three checks catches something the others cannot, so none of them is redundant:

| Layer    | Check                                                           | Catches                              |
| -------- | --------------------------------------------------------------- | ------------------------------------ |
| Manifest | `yarn constraints`, via `yarn.config.cjs`                       | A `workspace:*` entry in the package |
| Source   | `no-restricted-imports` in `packages/library/eslint.config.mjs` | An import no manifest entry declares |
| Emit     | `rootDir` on `@tooling/tsconfig/tsconfig.package.json`          | A relative path escaping the package |

The manifest check has the teeth against a deliberate add, and it runs inside every install as well
as in CI. An edge to another package fails first on that package's `workspace.dependents` list,
which [Dependents](./dependents.md) covers, and which cannot admit `@larder/lib` without closing a
cycle, since `@larder/lib` admits every package outside tooling. An edge to an app, which declares
no list, fails on the foundation check itself, which names this page in its failure:

```text
➤ @larder/lib is the root of the workspace dependency graph and may not depend on
  kitchen — see docs/wiki/practices/monorepo/dependencies/dependency-direction.md
```

The same constraint holds the package's tooling declarations to the product line, and a tooling
import from a module under `src/` is refused at the source by
`larder/no-product-source-tooling-imports` as well, which reports it for every product workspace
alike: [Tooling Layers](./tooling-layers.md) carries both.

The source check exists because the manifest is not the whole story: Yarn's `node_modules` linker
hoists, so a sibling workspace's package is resolvable from `packages/library` without ever
appearing in its manifest. An import can therefore be written, compile, and pass `yarn constraints`
while the manifest stays clean. `no-restricted-imports` is composed rather than assigned: flat
config replaces a rule's options wholesale, so assigning it would silently delete the repo-wide
barrel ban ([ESLint Configuration](../guardrails/eslint.md)):

```js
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
```

```js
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

The `@larder` scope is matched by a regular expression rather than a group because it carries the
one exemption. `@larder/lib/types` is this package's own type-only subpath, imported by its own name
rather than through `~/types` so the declarations it emits reference the single source file every
consumer resolves; a relative path into `dist/` would publish a second copy of each branded type,
unrelated to the first. It is a self-reference, not an edge to another workspace, and it carries no
runtime import. `docs/wiki/reference/workspaces/packages/library/type-only-module.md` covers the
subpath in full.

The emit check is free, and comes from the shared package tsconfig rather than from anything this
package declares: `rootDir` is `${configDir}/src`, so a relative specifier climbing out of the
package fails the build with `File is not under 'rootDir'` before anything reaches `dist/`.

## Adding a Package Below an Existing One

A new workspace states its layer by what it depends on, and the direction is settled before the
first import is written rather than discovered when the graph turns cyclic. Where two packages both
need a declaration, it moves down into a package they both already depend on: into `@larder/lib`
when the declaration is genuinely generic, and into the domain package that owns the concept when it
is not.

Pushing a business-aware helper into `@larder/lib` because two consumers wanted a shared home for it
is the recurring mistake, and it is the one this page exists to refuse. The foundation package is
not a place to put things that belong to two owners; it is the place for things that belong to no
owner. Publish the helper from the package that owns the concept, and let the second consumer depend
on that package.
