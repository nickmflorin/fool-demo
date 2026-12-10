# Compiler Toolchain

The repository installs TypeScript 7 and TypeScript 6 side by side. The `tsc` binary is TypeScript
7, and a consumer runs TypeScript 6 where it needs the compiler's programmatic API or declares a
version range that stops below 7.

## The Two Compiler Aliases

The `catalog:` section of `.yarnrc.yml` declares the two compilers as `npm:` aliases:

```yaml
catalog:
  '@typescript/native': npm:typescript@~7.0.2
  typescript: npm:@typescript/typescript6@^6.0.2
```

Every manifest that declares `typescript`, the root's included, declares `@typescript/native` too,
and takes both as `catalog:`. `yarn constraints` fails a workspace manifest that declares
`typescript` outside its peer dependencies without `@typescript/native`, and
`yarn constraints --fix` adds the missing entry. The two names resolve to different packages:

| Name                 | What it installs                                                                                           | Binary it adds |
| -------------------- | ---------------------------------------------------------------------------------------------------------- | -------------- |
| `@typescript/native` | TypeScript 7                                                                                               | `tsc`          |
| `typescript`         | The compatibility package `@typescript/typescript6`, which re-exports `@typescript/old`, a `typescript@^6` | `tsc6`         |

A script that calls `tsc` therefore runs TypeScript 7, while an import of the compiler API loads
TypeScript 6:

```typescript
import ts from 'typescript'; // TypeScript 6, through the compatibility package
```

The version of the compatibility package is its own, and differs from the version of the compiler
that it loads.

### The Tilde Pin on TypeScript 7

The TypeScript 7 range takes a tilde, which admits patch releases of 7.0 alone. TypeScript 7.1
changes the checker, with stricter distributive conditional types and DOM library changes. Lint and
the compiler-API tooling stay on the frozen 6.0 checker, which never gets those changes. The tilde
keeps a lockfile refresh from moving the type check to 7.1 on its own.

### The Yarn Version the Aliases Need

The aliases need Yarn 4.17.1 or later, which the `packageManager` field of the root manifest
satisfies. Run the following command to see the release in use:

```bash
yarn --version
```

Yarn attaches its built-in compatibility patch to any dependency named `typescript`, whatever
package an alias points at. A release older than 4.17.1 cannot install the aliases from a cold
cache, and a warm cache hides the failure. On the pinned release, an install still prints a `YN0066`
warning about the patch, which is harmless.

## The Compiler Each Consumer Runs

Which compiler a consumer runs follows from how it reaches TypeScript: through the `tsc` binary,
through an import of `typescript` or through the editor.

### Consumers of TypeScript 7

These consumers call `tsc`, apart from the editor, which can run a TypeScript 7 language server:

| Consumer    | How it reaches TypeScript 7                                                 |
| ----------- | --------------------------------------------------------------------------- |
| Type checks | Every workspace's `typecheck` script and the root's `typecheck:root`        |
| The editor  | The [native language server](#the-editors-native-language-server), where on |

### Consumers of TypeScript 6

Each of these consumers loads TypeScript 6 for a reason of its own:

| Consumer                                                     | Why it runs TypeScript 6                                                       |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| typescript-eslint and the repository's type-aware lint rules | They use the compiler API, and typescript-eslint's peer range stops short of 7 |
| The tooling sources and the specs that import `typescript`   | They use the compiler API                                                      |

### Running TypeScript 6's Compiler by Hand

The `tsc6` binary runs TypeScript 6. To compare the two compilers on one workspace, run `tsc6`
through that workspace:

```bash
yarn workspace <name> exec tsc6 -p tsconfig.json --noEmit
```

## Differences Between the Two Compilers

The two compilers do not behave identically on the repository's code. The known differences fall
into these groups:

1. **Type Checking of JavaScript**: how two JavaScript constructs are typed
2. **Command-Line Behavior**: how piped output and an exit code differ

### Type Checking of JavaScript

Both differences apply to JavaScript checked with `checkJs` on and `noImplicitAny` off:

| Construct                     | TypeScript 6                             | TypeScript 7          |
| ----------------------------- | ---------------------------------------- | --------------------- |
| A JSDoc `{object}` type       | `any`                                    | `object`              |
| An unannotated `let x = null` | A type that evolves with the assignments | The type stays `null` |

Each construct in the following block type checks on TypeScript 6 and is an error on TypeScript 7:

```javascript
/** @param {object} order */
const totalOf = order => order.total;

let match = null;
match = 'order';
```

### Command-Line Behavior

Code that parses `tsc` output or reads its exit code meets these differences:

| Behavior                                     | TypeScript 6 | TypeScript 7                          |
| -------------------------------------------- | ------------ | ------------------------------------- |
| Piped output while `FORCE_COLOR` is set      | Not colored  | Colored, unless `NO_COLOR` is set too |
| Exit code of a `--noEmit` run with a finding | 2            | 1                                     |

On TypeScript 7, the value of `FORCE_COLOR` does not matter, so plain output needs `NO_COLOR` beside
it:

```bash
# Correct: NO_COLOR keeps the piped output plain.
FORCE_COLOR=0 NO_COLOR=1 yarn typecheck:root | tee typecheck.log

# Disallowed: TypeScript 7 colors the piped output, although FORCE_COLOR is 0.
FORCE_COLOR=0 yarn typecheck:root | tee typecheck.log
```

## The Editor's Native Language Server

The TypeScript 7 native language server needs the `TypeScriptTeam.native-preview` extension, which
the workspace recommends, and the `js/ts.experimental.useTsgo` setting turned on. The committed
editor settings leave that setting unset, so each developer's user settings decide it. The extension
turns it on in user settings when it first activates, and a developer can opt out there.
