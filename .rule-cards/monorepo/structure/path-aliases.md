<!-- Generated from .rule-library/monorepo/structure/path-aliases.md by `yarn rules:build` — edit the library file, never this one. Rule body: 66f4dfcc39c8 -->

# Workspace Path Aliases

- **A workspace that aliases its own sources root spells the alias `~/*`: `src/`, or `app/` in a React Router frontend.**
- **No workspace spells its own sources root under another name.**
- **A compiled package declares the alias; every other workspace may and need not.**
- **An alias never names another workspace.**
- **Code importing another workspace writes its package name and resolves through its `exports` map** (`docs/wiki/practices/monorepo/structure/layout.md`).
- **The one alias a consumer declares on another package's behalf is the generated one below, and no code imports through it.**

## Declare It in the tsconfig
- **A workspace declares the alias in `compilerOptions.paths` of its `tsconfig.json`, with the workspace's own sources root as the target.**
- **A workspace whose `tsconfig.build.json` extends `tsconfig.package.json` while its `tsconfig.json` extends `tsconfig.node.json` declares `paths` in both.**

## Tell Every Resolver
- **Tell every tool that resolves an import at run time about the alias separately.**
- **Vitest learns the alias through `resolve.alias` in the workspace's Vitest config.**
- **Vite, in a frontend, learns the alias through `resolve: { tsconfigPaths: true }`, which reads `paths`.**
- **The emitted `dist/` is rewritten by `tsc-alias`, since nothing at run time can.**

## A Package That Emits Rewrites the Alias With `tsc-alias`
- **A compiled package runs `tsc-alias` directly after `tsc`, against the same config; the pair is the `compile` script.**
- **The ES-module emit passes `--resolve-full-paths` and the CommonJS one does not, because Node's ESM resolver performs no extension search.**
- **`tsc-alias` belongs to a package that emits through `tsc`.**

## The Generated Alias Is the Package's, and Its Consumers Declare It
- **A workspace the shadcn CLI generates into carries a second alias, `@/*`, because the CLI's `components.json` fixes that name and writes it into every file it generates.**
- **The package keeps the alias as its own; nothing rewrites a generated file to `~/`.**
- **A just-in-time package is compiled by each consumer's bundler, so the consumer declares the package's alias in its own tsconfig, pointing into the package.**
- **The consumer's own code never imports through `@/`: a module of the consumer that wants something from the package writes the package's name.**

## The Package's Own Name Is Used Where the Alias Would Duplicate a Type
- **A module imports a sibling through `~/`, with one exception: a declaration whose identity matters across the package boundary, such as a branded type, is imported by the package's own name.**

Full rule: .rule-library/monorepo/structure/path-aliases.md
