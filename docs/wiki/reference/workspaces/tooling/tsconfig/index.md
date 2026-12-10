# @tooling/tsconfig

`@tooling/tsconfig` holds the shared TypeScript configurations every TypeScript workspace extends.

## Content

`@tooling/tsconfig` lives at `tooling/tsconfig` and is a yarn workspace. How the configs build on
one another, how the `${configDir}` template variable resolves their paths against the extending
workspace rather than this package, and the deviations individual workspaces carry are
[Shared TypeScript Configurations](../../../monorepo/structure/typescript.md).

### What Belongs Here

This module describes what this package is, how it is structured, and how its pieces fit together.

### What Does Not

Three neighboring subjects are documented elsewhere:

| Not this                                  | It goes here instead                                   |
| ----------------------------------------- | ------------------------------------------------------ |
| A convention its code must follow         | [practices/](../../../../practices/index.md)           |
| Instructions aimed at an agent editing it | A `CLAUDE.md` alongside the code, where one is written |

## Commands

The workspace declares the formatting and lint scripts every workspace carries, which
[Workspace Scripts](../../../monorepo/structure/scripts.md) catalogues, with its own
`eslint.config.mjs` and `eslint.config.format.mjs`, and nothing beyond them:

```bash
yarn workspace @tooling/tsconfig lint     # eslint, then prettier
yarn workspace @tooling/tsconfig format   # prettier:format, then eslint:format
```

It stays in the root fan-out set, but `yarn workspaces foreach … run <script>` skips a workspace
that does not declare the script, so the root `dev`/`build`/`typecheck`/`test` runs are no-ops here.
`eslint` is declared, so the root lint fan-out, which runs `yarn workspaces foreach … run eslint`,
covers this workspace. CI's `tooling-lint` job runs its `eslint` and `prettier` scripts through the
shared lint action, and no other tooling job runs anything for it, because the package ships no
TypeScript.

## Boundary

A setting belongs here when more than one workspace should compile under it: the strictness every
workspace shares, and the module, emit and library settings one kind of workspace shares. The
package publishes JSON configs and nothing else (no TypeScript, and no scripts a workspace runs),
and [Workspace TypeScript Configuration](../../../../practices/monorepo/structure/typescript.md)
governs which config a workspace extends. Three neighboring subjects belong elsewhere:

| Not this                               | It goes here instead                       |
| -------------------------------------- | ------------------------------------------ |
| A setting one workspace needs          | That workspace's own `tsconfig.json`       |
| Lint configuration                     | `@tooling/eslint`                          |
| A module the compiler runs, or a check | `@tooling/monorepo`, or the tool's package |

## Source Layout

`src/` holds the configs, and the `exports` map in `package.json` publishes each one under its file
name, so `@tooling/tsconfig/tsconfig.base.json` resolves to `src/tsconfig.base.json`.

The package root holds files of the same names, each a one-line `extends` of its namesake in `src/`:

```json
{
  "extends": "./src/tsconfig.base.json"
}
```

### What Reads the Root-Level Files

A resolver that maps `@tooling/tsconfig/<name>` onto the package directory without reading `exports`
lands on a root-level file, which forwards it into `src/`. No reader in the repository takes that
route:

- **No path names one**: every `extends` in the repository names a config by its package specifier,
  such as `@tooling/tsconfig/tsconfig.tooling.json`, and no tracked file, editor setting under
  `.vscode/` or tool configuration names a root-level file by path, relative or absolute
- **TypeScript reads `exports`**: TypeScript resolves an `extends` specifier with its NodeNext JSON
  resolver, which follows the `exports` map into `src/`
- **The other readers read `exports`**: the installed oxc-resolver, the resolver family Vite's
  `resolve.tsconfigPaths` runs on in `pantry-console`, `kitchen` and `cookbook`, and get-tsconfig,
  which `eslint-import-resolver-typescript` and `tsc-alias` depend on, both resolved the specifier
  into `src/` on a fixture whose root-level and `src/` configs differed, measured on 2026-10-12

## Consumers

Every TypeScript workspace declares `"@tooling/tsconfig": "workspace:*"` as a devDependency and
extends one of the configs through the `exports` map, as do the repository root's `tsconfig.json`
and the idle scaler's `tsconfig.json` under `deploy/llm/`. Which config each kind of workspace
extends is
[Workspace TypeScript Configuration](../../../../practices/monorepo/structure/typescript.md).

A change to a config reaches past the typecheck. The Dockerfiles of several deployed workspaces copy
`tooling/tsconfig` into their build stage, and the Cloud Build triggers under `deploy/` for those
deployments list `tooling/tsconfig/**`, so a change to a config starts a build of each of them.

The configs extend only one another, so the package reaches nothing outside itself. Its
devDependencies, `@tooling/eslint` and `@tooling/prettier`, serve its own lint and format scripts.
