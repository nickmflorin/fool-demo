# Shared TypeScript Configurations

Every TypeScript workspace derives its compiler settings from the shared configs in the
[`tooling/tsconfig`](../../../../../tooling/tsconfig) workspace (`@tooling/tsconfig`). What a
package's own `tsconfig.json` may add to its `extends` line is
[Practices → Workspace TypeScript Configuration](../../../practices/monorepo/structure/typescript.md).
The shared files themselves are comment-free on purpose: this page is their documentation.

## The Base Configurations

`@tooling/tsconfig` exports these configs, each extending the one it builds on:

| #   | Config                     | Extends              | Purpose                                                                                                                                                                                                                                   | Extended by                                                                                      |
| --- | -------------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 1   | `tsconfig.base.json`       | -                    | Shared hygiene for every workspace: `target ES2023`, `strict`, `noEmit`, `skipLibCheck`, `esModuleInterop`, `isolatedModules`, `resolveJsonModule`, consistent casing. Excludes `node_modules`/`dist` in the extending package.           | everything, transitively                                                                         |
| 2   | `tsconfig.node.json`       | `tsconfig.base.json` | Node runtimes: `module`/`moduleResolution` `nodenext`, `types: ["node"]`. It carries no emit settings: every Node workspace's `tsconfig.json` extends it or a config built on it, as does an app that manages its own `outDir`/`rootDir`. | the `tsconfig.json` of `@larder/units`, `@larder/pantry`, `@larder/node-lib`, `api` and `larder` |
| 3   | `tsconfig.node.build.json` | `tsconfig.node.json` | The emit surface of a deployed Node app: `noEmit: false`, `incremental: false`, `src/` → `dist/`, with `src/**/*.spec.ts`, `src/**/*.test.ts` and `src/**/tests/**` excluded from the emit.                                               | no workspace today                                                                               |
| 4   | `tsconfig.package.json`    | `tsconfig.node.json` | Emitting Node libraries consumed by other workspaces: `noEmit: false`, `composite` (so they can participate in project references), declarations + declaration maps + source maps, `src/` → `dist/`.                                      | no workspace today                                                                               |
| 5   | `tsconfig.react-app.json`  | `tsconfig.base.json` | Browser/bundler workspaces where tsc only typechecks and the bundler emits: DOM libs, `module ES2022`, `moduleResolution bundler`, `jsx: react-jsx`, `verbatimModuleSyntax`.                                                              | no workspace today                                                                               |
| 6   | `tsconfig.tooling.json`    | `tsconfig.node.json` | Tooling workspaces, whose modules Node runs by stripping their types: `erasableSyntaxOnly`, which fails the typecheck on syntax that cannot be stripped.                                                                                  | the `tsconfig.json` of every tooling workspace with TypeScript                                   |

### Incremental Compilation in the Deployed App's Emit Base

`tsconfig.node.build.json` sets `incremental: false`, overriding the `incremental: true` that it
inherits from `tsconfig.base.json`. In the inherited mode, `tsc -p` writes its build info beside
`dist/`, outside the directory. While that file survives a deletion of `dist/`, the next `tsc -p`
emits nothing:

```jsonc
// tooling/tsconfig/src/tsconfig.node.build.json
{
  "compilerOptions": {
    "incremental": false,
  },
}
```

## How Extension Works

Packages extend the shared configs **by package name**, which resolves through `node_modules`
because each workspace declares `"@tooling/tsconfig": "workspace:*"` as a devDependency:

```json
{
  "extends": "@tooling/tsconfig/tsconfig.package.json",
  "compilerOptions": {
    "outDir": "dist/cjs"
  }
}
```

The shared configs use TypeScript's `${configDir}` template variable, so `include`, `exclude`,
`rootDir` and `outDir` written in the shared file resolve relative to the **extending package**, not
the shared file. The template variable is what lets a short emit config inherit `include: ["src"]`
and `rootDir: "src"` that point at its own package's directories.

## Known Deviations

Deviations live in the package tsconfig that needs them, never in the shared files. No workspace
carries one today.

## Adding a New Workspace

Which shared config each of a new workspace's tsconfig files extends, the `@tooling/tsconfig`
devDependency, and what a local file may add are
[Practices → Workspace TypeScript Configuration](../../../practices/monorepo/structure/typescript.md).
A new deviation from the shared baseline should be rare, and belongs in this page's
[Known Deviations](#known-deviations) list.

### The Compiler Dependencies

A new workspace that runs `tsc` declares both compiler aliases in its own manifest. The `tsc` that
its scripts call comes from `@typescript/native`, while `typescript` is what an import of the
compiler API resolves to, as [Compiler Toolchain](../compiler-toolchain.md) describes:

```jsonc
// Correct: both aliases come from the catalog.
{
  "devDependencies": { "@typescript/native": "catalog:", "typescript": "catalog:" },
}

// Disallowed: without the native alias, the workspace declares no dependency that supplies `tsc`.
{
  "devDependencies": { "typescript": "catalog:" },
}
```
