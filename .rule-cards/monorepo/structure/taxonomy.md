<!-- Generated from .rule-library/monorepo/structure/taxonomy.md by `yarn rules:build` — edit the library file, never this one. Rule body: b8a5a7674229 -->

# Workspace Taxonomy

A **workspace** is a JavaScript or TypeScript project declared in the root `package.json`
`workspaces` array, as `docs/wiki/reference/monorepo/structure/taxonomy.md` defines it. Every
workspace is exactly one of two categories, refined by exactly one sub-type, and the sub-type is
recorded in the workspace's own manifest.

## The Two Categories
- **An app stands alone (deployed, run or executed on its own) and is never a dependency of another workspace.**
- **A package exists to be consumed by apps and other packages, and never stands alone.**
- **Nothing depends on an app, and two apps that need the same code share it through a package, never by one importing the other.**
- **"Package" always means the category, never the manifest file.**
- **A workspace of the `reusable` sub-type is a reusable package, and one of the `frontend` sub-type is a frontend,** since "package" and "app" alone always name the category.

## The Eight Sub-Types
- **Place and configure a workspace by the second table: its sub-type settles its type, folder group, name form, delivery, sources root, producing task, `exports` and test environment.**
- **A frontend declaring `@react-router/dev` roots at `app/`.**
- **A package admitting both delivery models declares which it is as `workspace.delivery`.**
- **A package's scripts and `exports` are held to the delivery it declares.**
- **A sub-type's name never repeats its type: `ui`, never `ui-package`.**
- **A sub-type is added, moved or rescoped in that module and in every table naming it, in one change.**
- **Nothing else declares a member: the zod schema and the constraint derive from that module, and `yarn.config.cjs` requires it directly.**

## Choose the Sub-Type by What the Workspace Does
- **If another workspace imports it, it is a package.**
- **A package that ships components or a micro-frontend is `ui`.**
- **A package consumed only while developing (lint, type or test configuration) is `tooling`.**
- **Any other package is `reusable`.**
- **If it is deployed, it is an app.**
- **An app a person sees and uses is a `frontend`.**
- **An app that serves or works for other units is a `service`.**
- **If it is a test suite exercising the deployed apps, never deployed itself, it is an app of the `harness` sub-type.**
- **If it is a command someone runs on demand, never deployed and never a test suite, it is an app of the `cli` sub-type.**
- **A workspace that is both imported and deployed is two workspaces: split the importable surface into a package and keep the deployed unit an app.**

## Record the Classification in the Manifest
- **Every workspace declares a `workspace` field naming its type, its sub-type, its target (the path and name its sub-type places it at) and the reference module that documents it.**
- **A package also declares its delivery, `compiled` or `just-in-time`; an app declares none.**
- **The type and the sub-type are both written, and `yarn constraints` validates the pair together.**
- **A package also declares its dependents, the workspaces allowed to depend on it, and the sub-type decides whether it must: every package lists them, and an app never does, since nothing depends on an app.**
- **The type is written, never derived from the sub-type.**
- **`docs` is the repository-relative full path of the workspace's reference module and the only thing that connects a workspace to its page.**
- **A checker resolves the page through this field, never through the page's prose.**
- **Anything else a tool needs to know about a workspace is read the same way, from the root `workspaces` array and then each workspace's own manifest.**
- **A new check reads its workspaces rather than walking the docs tree and inferring backwards.**

## Create a New Workspace at Its Target
- **A new workspace goes at its target path, under its target name, from its first commit.**

## Read the Classification, Never the Path
- **Classify a workspace by the `workspace` field of its manifest, or by the Workspace Taxonomy table in `docs/wiki/reference/codebase-index.md`, never by where it sits.**
- **An existing workspace outside its group is incorrect and temporary: it moves to its `target`, is no template, and never excuses a new workspace outside its group.**
- **Never add a workspace to that list: it only shrinks, and an entry leaves it in the change that moves its workspace.**

## Names Follow the Sub-Type
- **Workspace names are hyphen-case.**
- **An app's name is unscoped; a package's name carries its sub-type's scope.**
- **The last segment of a name matches its directory, apart from the deliberate exceptions `docs/wiki/practices/monorepo/structure/folder-groups.md` records alongside the one-layer depth every directory keeps.**

Full rule: .rule-library/monorepo/structure/taxonomy.md
