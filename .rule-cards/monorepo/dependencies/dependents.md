<!-- Generated from .rule-library/monorepo/dependencies/dependents.md by `yarn rules:build` — edit the library file, never this one. Rule body: b3dbd5558de1 -->

# Dependents

Every package lists the workspaces allowed to depend on it, as `workspace.dependents` in its
manifest, and is imported and declared only by the workspaces the list admits. No list admits the
root, which is held to a line of its own in
`docs/wiki/practices/monorepo/dependencies/tooling-layers.md`.

- **Add a new edge by editing the manifest of the workspace depended on, never the dependent's.**

## The Sub-Type Decides Whether the List Is Declared
- **A workspace of sub-type `cli`, `frontend`, `harness` or `service` lists no dependents, and a workspace of sub-type `reusable`, `tooling` or `ui` lists them, `[]` where nothing may.**
- **A sub-type's requirement changes in the taxonomy and nowhere else.**

## An Entry Is a Name or a Selector
- **Write an entry as a workspace name or as a `type:` or `subtype:` selector, and put `!` before it to make it an exclusion.**
- **A selector reads the type and sub-type the manifest declares, never a path.**
- **Use a selector where the rule is the category, and names where it is a set of particular consumers.**

## Everything Else Is Derived From the Lists
- **Every consumer reads the lists through `@tooling/monorepo/workspaces/dependents`, the one resolver, and never keeps a copy.**
- **The allowed edges, every selector resolved, must form no cycle.**
- **A list never admits a dependent `RefusedDependents` in `tooling/monorepo/src/config/workspaces.mts` refuses it**, whatever its own exclusions say.
- **Never add a layer number to a manifest.**

## Every Entry Reaches a Workspace, and Appears Once
- **A name is a workspace the root manifest declares, other than the listing workspace.**
- **A selector names a type or sub-type the taxonomy declares and matches at least one workspace.**
- **No entry appears twice.**

Full rule: .rule-library/monorepo/dependencies/dependents.md
