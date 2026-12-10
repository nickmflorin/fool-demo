# Type Checking Scripts

Each workspace type checks its own sources through its own `typecheck` script, which the shared
vocabulary in [Workspace Scripts](../monorepo/structure/scripts.md) names. The root manifest
declares two scripts that type check, one fanning out to those workspace scripts and one covering
the files outside every workspace. The `tsc` that a workspace's `typecheck` script or
`typecheck:root` calls is TypeScript 7, as [Compiler Toolchain](../monorepo/compiler-toolchain.md)
describes. The root scripts are:

1. **`typecheck`**: runs every workspace's own `typecheck` script
2. **`typecheck:root`**: compiles the project over the configuration files that sit outside every
   workspace

## `typecheck`

The script runs `yarn libs:check` first, then every workspace's own `typecheck` script in parallel.
The `--exclude` flags in the root manifest decide which workspaces the fan-out leaves out, and the
root project is always among them.

```bash
yarn typecheck
```

## `typecheck:root`

The script compiles the root `tsconfig.json`, the project over the config files that sit outside
every workspace: `checks.config.mts`, `commitlint.config.mjs`, `cspell.config.mts`,
`eslint.config.format.mjs`, `eslint.config.mjs` and `yarn.config.cjs`, and a machine's gitignored
`checks.config.local.mts` where one exists.

```bash
yarn typecheck:root
```

It runs `tsc -p tsconfig.json`, and the project sets `noEmit`, so it writes nothing. No workspace's
`typecheck` reaches these files, and the root lint is type-aware but reports lint findings rather
than compiler diagnostics, so CI's `static` job runs this script after the root lint, wherever a
change reaches a file outside every workspace or a workspace the root manifest depends on. No
workspace's ESLint config sits in the project: each is linted without type information, like every
other `.mjs` file a workspace holds.
