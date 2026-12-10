<!-- Generated from .rule-library/monorepo/dependencies/dependency-direction.md by `yarn rules:build` — edit the library file, never this one. Rule body: 69457a764c19 -->

# Dependency Direction

`docs/wiki/practices/monorepo/dependencies/single-version-policy.md` governs which **version** of a
dependency a workspace declares. This rule governs which dependencies it is allowed to declare at
all.

An edge in the workspace graph points from the more specific package to the more general one, and
never back. Resolve a cycle by moving the shared declaration down into a package both sides already
depend on, never by adding the reverse edge.

## `@larder/lib` Is the Root and Depends on No Product Workspace
- **Every other workspace may depend on it.**
- **It depends on no workspace outside `tooling/`, and that is an invariant rather than a current state of affairs.**
- **Every product workspace, `@larder/lib` included, declares tooling only as `devDependencies`, and only the toolchain (`@tooling/cspell`, `@tooling/tsconfig`, `@tooling/eslint`, `@tooling/testing` and `@tooling/prettier`).**
- **The same ban applies at the source level, whatever the manifest says.**
- **A utility that needs a monorepo import is not a foundation utility, and belongs in the package that owns the framework or business concern the import names, never in `@larder/lib` with the edge added to make it compile.**

## Checks Enforce It, at Different Layers
- **`no-restricted-imports` is composed rather than assigned, so the repo-wide barrel ban survives alongside it.**
- **A runtime module imports `@larder/lib/types` by the package's name, never through `~/types`.**

## Adding a Package Below an Existing One
- **A new workspace states its layer by what it depends on, before the first import is written.**
- **Where two packages both need a declaration, it moves down into a package they both already depend on, into `@larder/lib` when it is generic, and into the domain package that owns the concept when it is not.**
- **Never push a business-aware helper into `@larder/lib` to give two consumers a shared home.**

Full rule: .rule-library/monorepo/dependencies/dependency-direction.md
