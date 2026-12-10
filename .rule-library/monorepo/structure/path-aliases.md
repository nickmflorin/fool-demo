---
description:
  'A workspace aliases its own sources root as ~/*; every tool that resolves an import is told about
  the alias, a package that emits rewrites it out of dist/ with tsc-alias, and the @/* alias the
  shadcn CLI writes is declared by each consumer for the package and imported through by none'
paths:
  - '**/tsconfig*.json'
  - '**/vitest.config.*'
  - '**/package.json'
select:
  acts: ['design-document']
  anticipates: ['**/vite.config.*']
enforcement:
  - type: 'tool'
    by: ['eslint:no-restricted-imports']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['build.config']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/path-aliases.md -->

# Workspace Path Aliases

<!-- illustrative-names: @larder/scheduling -->

- **A workspace that aliases its own sources root spells the alias `~/*`: `src/`, or `app/` in a
  React Router frontend.**
- **No workspace spells its own sources root under another name.**
- **A compiled package declares the alias; every other workspace may and need not.** A workspace
  that emits nothing keeps correct relative imports as long as the file does not move.
- `docs/wiki/practices/code-quality/code-organization/relative-imports.md` sets when an import is
  written through the alias and when relatively; this rule governs how the alias is declared and
  what has to resolve it.
- **An alias never names another workspace.**
- **Code importing another workspace writes its package name and resolves through its `exports`
  map** (`docs/wiki/practices/monorepo/structure/layout.md`).
- **The one alias a consumer declares on another package's behalf is the generated one below, and no
  code imports through it.**

## Declare It in the tsconfig

- **A workspace declares the alias in `compilerOptions.paths` of its `tsconfig.json`, with the
  workspace's own sources root as the target.**

```json
// Correct, in a package's tsconfig.json: the target is the workspace's own sources root.
{
  "extends": "@tooling/tsconfig/tsconfig.node.json",
  "compilerOptions": { "paths": { "~/*": ["./src/*"] } }
}

// Disallowed, in the same tsconfig.json: the sources root takes a name of its own.
{
  "extends": "@tooling/tsconfig/tsconfig.node.json",
  "compilerOptions": { "paths": { "#src/*": ["./src/*"] } }
}
```

`paths` is not inherited into a config that extends a different base.

- **A workspace whose `tsconfig.build.json` extends `tsconfig.package.json` while its
  `tsconfig.json` extends `tsconfig.node.json` declares `paths` in both.**

```json
// Correct, in that workspace's tsconfig.build.json: the emit config declares `paths` again.
{
  "extends": "@tooling/tsconfig/tsconfig.package.json",
  "compilerOptions": { "outDir": "dist/cjs", "paths": { "~/*": ["./src/*"] } }
}

// Disallowed, the same tsconfig.build.json: `paths` sits in tsconfig.json alone, so the emit fails
// to resolve what the editor resolved.
{
  "extends": "@tooling/tsconfig/tsconfig.package.json",
  "compilerOptions": { "outDir": "dist/cjs" }
}
```

## Tell Every Resolver

`paths` instructs the type checker and nothing else. Each tool that resolves an import at run time
is told about the alias separately, and a tool left out fails with a module-not-found error naming
`~/…`:

| Resolver                  | How it learns the alias                                                  |
| ------------------------- | ------------------------------------------------------------------------ |
| `tsc`, the editor, ESLint | `compilerOptions.paths`                                                  |
| Vitest                    | `resolve.alias` in the workspace's Vitest config                         |
| Vite, in a frontend       | `resolve: { tsconfigPaths: true }`, which reads `paths`                  |
| The emitted `dist/`       | `tsc-alias`, which rewrites the specifier, since nothing at run time can |

- **Tell every tool that resolves an import at run time about the alias separately.**
- **Vitest learns the alias through `resolve.alias` in the workspace's Vitest config.**
- **Vite, in a frontend, learns the alias through `resolve: { tsconfigPaths: true }`, which reads
  `paths`.**
- **The emitted `dist/` is rewritten by `tsc-alias`, since nothing at run time can.**

```typescript
// Correct, in a package's vitest.config.mts: a spec imports `~/…` with no build.
export default defineConfig({
  resolve: {
    alias: { '~': fileURLToPath(new URL('./src', import.meta.url)) },
  },
});

// Disallowed, in the same vitest.config.mts: no alias, so every spec importing `~/…` fails with a
// module-not-found error while the typecheck passes.
export default defineConfig({
  test: { include: ['tests/**/*.test.ts'] },
});
```

## A Package That Emits Rewrites the Alias With `tsc-alias`

TypeScript does not rewrite `~/*` on emit.

- **A compiled package runs `tsc-alias` directly after `tsc`, against the same config; the pair is
  the `compile` script.**

`tsc-alias` rewrites each alias in the emitted `.js` and `.d.ts` files to a relative path.

```json
// Correct, in a package's manifest.
{
  "scripts": {
    "compile": "yarn compile:cjs && yarn compile:esm",
    "compile:cjs": "tsc -b tsconfig.build.json && tsc-alias -p tsconfig.build.json",
    "compile:esm": "tsc -b tsconfig.build.esm.json && tsc-alias -p tsconfig.build.esm.json --resolve-full-paths && echo '{\"type\":\"module\"}' > dist/esm/package.json"
  },
  "devDependencies": { "tsc-alias": "catalog:" }
}

// Disallowed: the alias is declared and nothing rewrites it, so dist/ imports `~/…` and the first
// consumer fails at run time with the package's own build passing.
{ "scripts": { "compile": "tsc -b tsconfig.build.json" } }
```

- **The ES-module emit passes `--resolve-full-paths` and the CommonJS one does not, because Node's
  ESM resolver performs no extension search.**
- **`tsc-alias` belongs to a package that emits through `tsc`.** A frontend's bundler resolves the
  alias as it bundles, and a just-in-time package is compiled by its consumer's bundler, so neither
  runs it.

## The Generated Alias Is the Package's, and Its Consumers Declare It

- **A workspace the shadcn CLI generates into carries a second alias, `@/*`, because the CLI's
  `components.json` fixes that name and writes it into every file it generates.**
- **The package keeps the alias as its own; nothing rewrites a generated file to `~/`.**
- **A just-in-time package is compiled by each consumer's bundler, so the consumer declares the
  package's alias in its own tsconfig, pointing into the package.** That declaration is the one
  configuration value outside a package that names its `src/`, and it is the package's alias rather
  than the consumer's.

```json
// Correct, in a consumer's tsconfig.json: the consumer resolves the package's own alias.
{
  "compilerOptions": {
    "paths": {
      "~/*": ["./app/*"],
      "@/*": ["../../../ui/base/src/*"]
    }
  }
}

// Disallowed, in the same tsconfig.json: nothing maps `@/`, so the package's generated files fail
// to resolve `@/lib/utils` when this consumer compiles them.
{
  "compilerOptions": {
    "paths": {
      "~/*": ["./app/*"]
    }
  }
}
```

- **The consumer's own code never imports through `@/`: a module of the consumer that wants
  something from the package writes the package's name.**

```typescript
// Correct: the consumer names the package, through an export it declares: the key
// `./components/buttons`, whose target is `./src/components/buttons/index.ts`.
import { Button } from '@ui/base/components/buttons/legacy';

// Disallowed: the consumer reaches into the package through the alias it declared for the
// package's generated files.
import { Button } from '@/shadcn/button';
```

## The Package's Own Name Is Used Where the Alias Would Duplicate a Type

- **A module imports a sibling through `~/`, with one exception: a declaration whose identity
  matters across the package boundary, such as a branded type, is imported by the package's own
  name.**

`tsc-alias` rewrites `~/types` to a relative path in the emitted declarations, which gives `dist/` a
second declaration of every branded type, and two declarations of a `unique symbol` are two
unrelated types.

```typescript
// Correct, in a module of @larder/scheduling: the brand resolves to one declaration, in the
// package and in every consumer.
import type { SessionId } from '@larder/scheduling/types';

// Disallowed, in the same module: tsc-alias rewrites the specifier to a relative path, so dist/
// declares the brand a second time and a consumer's two copies are not assignable.
import type { SessionId } from '~/types';
```
