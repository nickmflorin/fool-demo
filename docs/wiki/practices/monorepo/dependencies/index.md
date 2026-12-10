# Dependencies

<!-- illustrative-names: @larder/lib -->

How dependency versions are declared, shared and enforced across the monorepo's workspaces, and
which dependencies a workspace is allowed to declare at all.

## Sections

1. [Single Version Policy](./single-version-policy.md): Every shared external dependency is declared
   once, in the Yarn catalog (`.yarnrc.yml`), and referenced as `catalog:`; internal packages use
   `workspace:*`; `yarn constraints` enforces both, plus the documented exceptions for the Themekit
   auth theme
2. [Dependency Direction](./dependency-direction.md): The workspace graph points from the more
   specific package to the more general one and never back; `@larder/lib` is its root and depends on
   no workspace outside `tooling/`, enforced at the manifest, the source and the emit
3. [Dependents](./dependents.md): Every package lists, as `workspace.dependents`, the workspaces
   allowed to depend on it, by name or by type and sub-type selector; one resolver feeds lint, the
   constraint, the cycle check and the layers page, and the allowed edges stay acyclic
4. [Tooling Layers](./tooling-layers.md): Every tooling package lists the tooling packages allowed
   to depend on it, and the layers are derived from those lists; the toolchain is exempt in config
   files and scripts, a product workspace takes tooling only where a tool reads it, the root imports
   only the toolchain from its config files, and every `git` and `gh` call runs through
   `@tooling/github`

## Content

This module is policy rather than description (it governs what a `package.json` is allowed to say),
which is why it sits under practices and mirrors into the rule trees, while the mechanics of the
workspaces themselves are described in reference.

### What Belongs Here

This module holds the rules that constrain how dependencies are declared and versioned, and which
edges the workspace graph admits.

### What Does Not

Four neighboring subjects have pages of their own:

| Not this                                      | It goes here instead                                                                                |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Which package owns a given value              | [Zones of Responsibility](../structure/packages/zones-of-responsibility.md)                         |
| Which shared tsconfig a package extends       | [Reference → Shared TypeScript Configurations](../../../reference/monorepo/structure/typescript.md) |
| What each workspace script is called and does | [Reference → Workspace Scripts](../../../reference/monorepo/structure/scripts.md)                   |
| What a package.json must declare              | [Workspace Script Requirements](../structure/scripts.md)                                            |
