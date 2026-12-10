<!-- Rule-sync: 66f4dfcc39c8 -->

# Workspace Path Aliases

<!-- illustrative-names: @larder/scheduling -->

This page argues why a workspace aliases its own sources root as `~/*`, why declaring the alias once
is never enough, and why a package that emits has to rewrite it out of its output.

## Content

A path alias is a convenience with an unusual failure mode: it is declared in one file and consumed
by four tools, and only the type checker reads the declaration without being told to. The type
checker resolves it, the editor shows no error, and the import fails in the test runner, in the
bundler or (worst) in a consumer, at run time, from a `dist/` whose build passed. Every rule here
exists to close one of those gaps.

### What Belongs Here

This page sets how the alias is declared, which resolvers have to be told about it, and how an
emitting package removes it from its output.

### What Does Not

Three neighboring subjects have pages of their own:

- **When an import is written through the alias and when it is written relatively**:
  [Relative Imports](../../code-quality/code-organization/relative-imports.md)
- **Which shared tsconfig a workspace extends**:
  [Workspace TypeScript Configuration](./typescript.md)
- **How one workspace imports another, which is never through an alias**:
  [Workspace Contents](./layout.md)

## The Alias Names the Workspace's Own Sources Root

A workspace that aliases its own sources root spells the alias `~/*`: `src/`, or `app/` in a React
Router frontend.

```json
// Correct, in a package's tsconfig.json: the target is the workspace's own sources root.
{
  "extends": "@tooling/tsconfig/tsconfig.node.json",
  "compilerOptions": {
    "paths": {
      "~/*": ["./src/*"]
    }
  }
}
```

```json
// Disallowed, in the same tsconfig.json: the sources root takes a name of its own, so a specifier
// reads differently in this workspace than in every other.
{
  "extends": "@tooling/tsconfig/tsconfig.node.json",
  "compilerOptions": {
    "paths": {
      "#src/*": ["./src/*"]
    }
  }
}
```

The alias buys one thing: a specifier that says which module owns a declaration, at any nesting
depth, and keeps saying it when the importing file moves. `../../primitives/numbers` means something
different two directories away; `~/primitives/numbers` does not.

A compiled package declares the alias; every other workspace may and need not. The line follows the
emit rather than the size of the workspace. A compiled package's sources are rewritten into `dist/`
and its consumers resolve that output, so the alias, with the `tsc-alias` pass below, is what keeps
a specifier that climbed out of a directory from reaching the emit at all. A workspace that emits
nothing has no such boundary: a relative import inside it is resolved by the same bundler that
resolved everything else, and it stays correct as long as the file does not move. Where such a
workspace wants the alias for its own reading, it declares it, under this spelling and no other.

`paths` is not inherited into a config that extends a different base. A workspace whose
`tsconfig.build.json` extends `tsconfig.package.json` while its `tsconfig.json` extends
`tsconfig.node.json` declares `paths` in both, or the emit fails to resolve what the editor
resolved.

```json
// Correct, in the same workspace's tsconfig.build.json: the emit config declares `paths` again,
// because its base is not the one tsconfig.json extends.
{
  "extends": "@tooling/tsconfig/tsconfig.package.json",
  "compilerOptions": {
    "outDir": "dist/cjs",
    "paths": { "~/*": ["./src/*"] }
  }
}
```

```json
// Disallowed, the same tsconfig.build.json: `paths` sits in tsconfig.json alone, so the emit fails
// to resolve the `~/…` specifiers the editor resolved.
{
  "extends": "@tooling/tsconfig/tsconfig.package.json",
  "compilerOptions": {
    "outDir": "dist/cjs"
  }
}
```

An alias never names another workspace. Code importing another workspace writes its package name and
resolves through its `exports` map, which is what lets that package move a file without breaking its
consumers ([Workspace Contents](./layout.md) argues it). The one alias a consumer declares on
another package's behalf is the generated one in the next section, and no code imports through it.

## The Generated Alias Is the Package's, and Its Consumers Declare It

A workspace the shadcn CLI generates into carries a second alias, `@/*`. The CLI's `components.json`
fixes that name and writes it into every file it generates, so `button.tsx` imports `@/lib/utils`
whether or not anybody wanted it to. Rewriting the generated files to `~/` would put an import hunk
in every file's diff against the registry, which each refresh would have to carry by hand, and would
make each local copy harder to compare with the component it was generated from. The same reason
leads [Component Files and Folders](../../code-quality/code-organization/component-files.md) to
leave the shape of those files alone. So the package keeps `@/*` as its own.

Keeping `@/*` creates a problem for a just-in-time package. Its consumers compile it with their own
bundlers, the generated files import `@/lib` and `@/components`, and a consumer's bundler has never
heard of `@/`. The consumer therefore declares the package's alias in its own tsconfig, pointing
into the package:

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
```

```json
// Disallowed, in the same consumer's tsconfig.json: nothing maps `@/`, so the package's generated
// files fail to resolve `@/lib/utils` when this consumer compiles them.
{
  "compilerOptions": {
    "paths": {
      "~/*": ["./app/*"]
    }
  }
}
```

The consumer's `@/*` entry is the one configuration value outside a package that names its `src/`,
which [Workspace Contents](./layout.md) otherwise forbids, and it is admitted because it is the
package's alias rather than the consumer's: the consumer is completing the package's compilation,
not reaching into it. What keeps the exception narrow is that the consumer's own code never imports
through the alias. A module of the consumer that wants something from the package writes the
package's name, so the boundary the `exports` map draws is still the one every consumer sees.

```typescript
// Correct: the consumer names the package, through an export it declares, the key
// `./components/buttons`, whose target is `./src/components/buttons/index.ts`.
import { Button } from '@ui/base/components/buttons/legacy';

// Disallowed: the consumer reaches into the package through the alias it declared for the
// package's generated files.
import { Button } from '@/shadcn/button';
```

The import through `@/` is tempting precisely because it works: the alias is declared, the file is
there, and the import resolves. What it costs is everything the `exports` map was for. A file
reached that way is a public API the package never published, and the package can no longer move it.

## Every Resolver Is Told Separately

`paths` instructs the type checker and nothing else. The rest of this page follows from that fact,
and it is easy to miss because the type checker is the tool an author is looking at while they write
the import. Each tool that resolves an import at run time is told about the alias on its own terms,
and a tool left out fails with a module-not-found error naming `~/…`:

| Resolver                  | How it learns the alias                                                  |
| ------------------------- | ------------------------------------------------------------------------ |
| `tsc`, the editor, ESLint | `compilerOptions.paths`                                                  |
| Vitest                    | `resolve.alias` in the workspace's Vitest config                         |
| Vite, in a frontend       | `resolve: { tsconfigPaths: true }`, which reads `paths`                  |
| The emitted `dist/`       | `tsc-alias`, which rewrites the specifier, since nothing at run time can |

```typescript
// Correct, in a package's vitest.config.mts: a spec imports `~/…` with no build.
export default defineConfig({
  resolve: {
    alias: { '~': fileURLToPath(new URL('./src', import.meta.url)) },
  },
});
```

```typescript
// Disallowed, in the same vitest.config.mts: no alias, so every spec importing `~/…` fails with a
// module-not-found error while the typecheck passes.
export default defineConfig({
  test: { include: ['tests/**/*.test.ts'] },
});
```

The Vitest entry is why a suite runs against source rather than against `dist/`, which keeps a spec
honest about the code that was just edited rather than the code that was last compiled.

## A Package That Emits Rewrites the Alias With `tsc-alias`

TypeScript resolves `~/*` through `paths` and does **not** rewrite the specifier on emit. The
consequence is that a compiled `dist/formatting/currency.js` still asks Node for
`~/primitives/numbers`, which Node has never heard of.

`tsc-alias` closes the gap between the specifier TypeScript emits and the path Node needs. It walks
the emitted `.js` and `.d.ts` files and replaces each alias with the real relative path, so it runs
directly after `tsc`, against the same config, and the pair is the `compile` script:

```json
// Correct, in a package's manifest: `tsc-alias` runs after each `tsc`, so `dist/` asks Node for
// relative paths only.
{
  "scripts": {
    "compile": "yarn compile:cjs && yarn compile:esm",
    "compile:cjs": "tsc -b tsconfig.build.json && tsc-alias -p tsconfig.build.json",
    "compile:esm": "tsc -b tsconfig.build.esm.json && tsc-alias -p tsconfig.build.esm.json --resolve-full-paths && echo '{\"type\":\"module\"}' > dist/esm/package.json"
  },
  "devDependencies": { "tsc-alias": "catalog:" }
}
```

```json
// Disallowed: the alias is declared and nothing rewrites it, so dist/ imports `~/…` and the first
// consumer fails at run time with the package's own build passing.
{ "scripts": { "compile": "tsc -b tsconfig.build.json" } }
```

What makes a missing `tsc-alias` pass dangerous is where it surfaces. The package typechecks, its
suite passes, because Vitest resolves the alias from source, and its `compile` exits zero. The
failure belongs to whichever workspace first requires the emitted file, and it names a specifier
that appears nowhere in that workspace's code.

The ES-module emit passes `--resolve-full-paths` and the CommonJS one does not. Node's ESM resolver
performs no extension search, so an emitted `import './file-size'` resolves for no consumer loading
the package through `import`; CommonJS resolution finds it either way.

`tsc-alias` belongs to a package that emits through `tsc`. A frontend's bundler resolves the alias
as it bundles, and a just-in-time package is compiled by its consumer's bundler, so neither runs it.

## The Package's Own Name Is Used Where the Alias Would Duplicate a Type

A module imports a sibling through `~/`, with one exception: a declaration whose identity matters
across the package boundary is imported by the package's own name.

The package-name exception follows from what `tsc-alias` does. It rewrites `~/types` to a relative
path in the emitted declarations, which gives `dist/` its own declaration of every branded type, and
two declarations of a `unique symbol` are two unrelated types. A consumer holding a value branded
from `dist/` and a parameter typed by the same brand from source would be told the two are not
assignable. Imported by the package's name, the type resolves to one source file for the package and
every consumer alike. A package publishing branded types imports them by its own name for that
reason.

```typescript
// Correct, in a module of @larder/scheduling: the brand resolves to one declaration, in the
// package and in every consumer.
import type { SessionId } from '@larder/scheduling/types';

// Disallowed, in the same module: tsc-alias rewrites the specifier to a relative path, so dist/
// declares the brand a second time and a consumer's two copies are not assignable.
import type { SessionId } from '~/types';
```
