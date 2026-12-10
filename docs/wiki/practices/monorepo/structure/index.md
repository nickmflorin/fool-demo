# Workspace Structure

This module holds the rules that decide what a workspace is and what it contains: how it is
classified, where its sources sit, which TypeScript configuration it extends, which scripts it
declares, and which manifest fields are its own to choose.

## Sections

1. [apps/](./apps/index.md): What a workspace of the app category carries, and what each app
   sub-type changes about it
2. [packages/](./packages/index.md): What a workspace of the package category carries, and what each
   package sub-type changes about it
3. [ui-workspaces/](./ui-workspaces/index.md): The folder vocabulary a workspace uses when it
   renders something, shared by the frontends and the UI packages
4. [What Every Workspace Carries](./every-workspace.md): The one list of what every yarn workspace
   carries, with the page that argues each row and the check that enforces it
5. [Explicit Exports](./explicit-exports.md): Every key in an `exports` map names one public entry
   and targets one file, a folder's barrel or a single module, and nothing carries a wildcard
6. [Folder Groups](./folder-groups.md): Each sub-type names one directory at the repository root,
   every group holds its workspaces one layer deep, and what that fixed depth buys
7. [Workspace Contents](./layout.md): Sources live in `src/`, the workspace root holds manifests and
   configuration, and an app roots its sources elsewhere only where its framework says
8. [Workspace Manifest Fields](./manifests.md): The six fields every workspace declares, the fields
   that are inert here, and the four whose correct value differs between workspaces
9. [Workspace Path Aliases](./path-aliases.md): A workspace aliases its own sources root as `~/*`,
   every resolver is told about the alias separately, and a package that emits rewrites it out of
   `dist/` with `tsc-alias`
10. [Workspace Script Requirements](./scripts.md): The formatting scripts every `package.json`
    declares, the lint surface every yarn workspace adds, and the parts that may not be altered
11. [Workspace Taxonomy](./taxonomy.md): Every workspace is an app or a package, classified by a
    sub-type in its manifest; the classification is read from the manifest rather than the path, and
    a new workspace is created at its target
12. [Workspace Test Configuration](./testing.md): Vitest is the runner every workspace but a harness
    and @tooling/tsconfig declares, configured at the workspace root from its first commit
13. [Workspace TypeScript Configuration](./typescript.md): Every tsconfig extends one of the four
    shared bases, and `tsconfig.json` is the compile surface while `tsconfig.build.json` is the emit
    surface

## Structure

Child modules at this level are `[scope]/`, one per set of workspaces a group of rules binds, named
for what the set has in common. `apps/` and `packages/` are the two categories, and a module such as
`ui-workspaces/` exists where a concern crosses them and belongs to neither.

Pages at this level are `[subject].md`, one per subject a workspace's structure is decided on, each
binding every workspace whatever its sub-type. A subject earns a page when a reader can arrive
asking about it alone: someone placing a source file, someone changing a compiler setting and
someone adding a script are three readers, and one page serving all three serves none of them well.

## Content

Every page at this level binds every workspace, which is what makes the pages siblings. A
requirement that holds for one sub-type and not another is a different kind of statement, and it is
filed under the sub-type it binds rather than stated at this level with an exception attached.

Without one page per subject, a requirement lands in whichever page its author happens to be
editing. What a workspace carries then spreads across the page about adding one, the page about its
scripts and the page about its layout, so a reader assembles the answer from several places and an
author changing it has to find every copy.

### What Belongs Here

This module sets the requirements that hold for a workspace's whole life and for every workspace
alike: what it is classified as, what its directory holds, what its manifest declares, and what its
configuration extends.

### What Does Not

Four neighboring subjects have pages of their own:

| Not this                                                | It goes here instead                                         |
| ------------------------------------------------------- | ------------------------------------------------------------ |
| The act of creating a workspace, and what it reaches    | [Adding a Workspace](../adding-a-workspace.md)               |
| Which packages a workspace may depend on                | [dependencies/](../dependencies/index.md)                    |
| How lint configuration is shared and layered            | [ESLint Configuration](../guardrails/eslint.md)              |
| What the structure currently is, workspace by workspace | [Reference → Monorepo](../../../reference/monorepo/index.md) |
