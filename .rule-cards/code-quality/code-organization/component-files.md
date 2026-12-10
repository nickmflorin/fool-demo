<!-- Generated from .rule-library/code-quality/code-organization/component-files.md by `yarn rules:build` — edit the library file, never this one. Rule body: 45db67de204e -->

# Component Files and Folders

This rule sets what a component file is, what it may export, and how components are grouped into
folders. What a component file is named is
`docs/wiki/practices/code-quality/code-organization/file-names.md`.

## A Component File Exports One Component
- **Every `.tsx` file is a component file**, apart from the files a framework or a tool shapes, below.
- **A `.ts` file that exports a component is a component file too.**
- **A component file exports exactly one component.**
- **Beside that component, a component file exports types and nothing else**: its props interface, named `[Name]Props` for the component per `docs/wiki/practices/ui/components/placement.md`, and any type its consumers name.
- **A constant, a helper, a hook, a context or a variants function a consumer needs lives in a `.ts` module of its own**, because React Refresh reloads whole any module that exports a value beside its component.
- **A component file may hold without exporting it a constant only it reads**, and a module-local component that owns one element of its consumer, declared above its first use per `docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/components.md`.
- **Every limit is applied while the file is written.**

### A Set Rendered per Member Is a Component
- **Where each member of a set renders differently, the rendering is one component that takes the member as a prop, and every consumer renders it in JSX**: `<OrderStatusIcon status={status} />`.
- **Never export a record keyed by a set whose values are components or elements** (`Record<OrderStatus, ReactElement>`, `Record<OrderStatus, LucideIcon>`, `Record<Variant, ComponentType<BadgeProps>>`), from a `.tsx` or a `.ts` file, and never as a field of a model record keyed by the set.
- **That component's file may hold, unexported, a record of components keyed by the set**, such as `{ pending: Clock, ... }`, and render the member's entry.

### The Files a Framework or a Tool Shapes
- **A spec file** (`*.test.tsx`, `*.spec.tsx`) is outside this rule.
- **A Storybook stories file** (`*.stories.tsx`) exports what Component Story Format reads: a default meta object and one named story per state.
- **A React Router route module, `root.tsx` included,** exports its default component, the `ErrorBoundary`, `HydrateFallback` and `Layout` components, and the non-component names the `allowExportNames` option of `react-refresh/only-export-components` lists (`loader`, `action`, `meta`, `links` and the rest).
- **An entry module** exports what its host calls, or nothing: React Router's `entry.client.tsx` and `entry.server.tsx` (its default request handler, `streamTimeout` and `handleError`), and a Vite entry such as the auth theme's `main.tsx`.
- **A file a tool regenerates** keeps the tool's shape: Themekit's `kc.gen.tsx`, and the shadcn CLI's files below.

### The Files the shadcn CLI Generates
- **A file the shadcn CLI generates keeps the CLI's shape**: it may export several components (`dropdown-menu.tsx` exports `DropdownMenu`, `DropdownMenuItem` and the rest) and a value beside them (`button.tsx` exports `buttonVariants`).
- **The exception covers the generated files**, in the folder the `ui` alias in the workspace's `components.json` names, and a hand-written placeholder there that re-exports what its generated file would export.
- **A component written by hand in that folder follows this rule.**

## No Folder Stands In for a Component
- **A component folder is disallowed in every workspace, UI packages included.**

## A Folder of Components Is a Group
- **Where components are grouped into folders, the folder is a group** (a category that holds components), never a component itself.
- **A large component with many pieces gets a hyphen-case group folder named for it**, and each piece is a component file inside it.
- **A group folder carries no index file, apart from the two _The Index a UI Package Exports_ admits**: an `index.ts` in `my-large-form/` re-exporting `./MyLargeForm` is a component folder under another name.
- **A consumer imports the component file it needs by its own path.**

## The Index a UI Package Exports
- **The index files a tree of components may hold are the one a UI package's `package.json` `exports` entry resolves to, and the index of a submodule inside the group it exports.**
- **That index re-exports each component from its own file, and a submodule through the submodule's own index**, and no other folder of components beneath it carries an index of its own.
- **In a frontend**, no folder of components carries an index file.
- **In a UI package**, a folder of components carries none unless a manifest export resolves to it or it is a submodule of the group that export resolves to.
- **A module's member folders are not folders of components**, and carry the `index.ts` `docs/wiki/practices/code-quality/code-organization/modularization.md` gives them, apart from `hooks/`, whose index is `docs/wiki/practices/code-quality/code-organization/hooks/hook-barrels.md`.

### A Submodule of an Exported Group
- **In a UI package, a group whose index a manifest `exports` entry resolves to may hold a submodule**: a hyphen-case folder of components on one subject within the group.
- **A set of related component files earns the submodule**, per `docs/wiki/practices/code-quality/code-organization/modularization.md`: several non-supplementary files that relate to each other more than to the group's other files.
- **A folder for one component is never a submodule**, and its index makes it a component folder.
- **The submodule carries an `index.ts` of its own, which is its public surface.**
- **The group's index re-exports the submodule through that index, never from a file inside it**, per `docs/wiki/practices/code-quality/code-organization/submodule-exports.md`: a wildcard where the two expose the same names, and a named subset where they differ.
- **The submodule's index exports only what a consumer outside the package is meant to use.**
- **The submodule gets no `exports` entry of its own on that ground alone**, so the consumer's import path stays the group's.

### A UI Package's Bucket Split Into Exported Submodules
- **In a UI package, a top-level bucket under `src/components/` may be split into submodules where its one index would export so much that importing it as a single `exports` entry bloats a consumer's bundle.**
- **Each submodule of a split bucket takes an `exports` key of its own, pointing at its own index**, as `"./components/<bucket>/<submodule>": "./src/components/<bucket>/<submodule>/index.ts"`.
- **A submodule nested inside a split submodule carries an index that its parent submodule re-exports, and takes no `exports` key of its own**, as a submodule of any exported group does.
- **The bucket's index keeps the bucket's key and exports only what sits at the bucket's top level**: its top-level component files, and its top-level `hooks/`, types and context.
- **A split submodule may hold its own `hooks/`, `context.ts`, `types.ts` and nested submodules**, as any module does.
- **A bucket that is not split keeps the form the section above sets**: its submodules are re-exported through the bucket's index and take no `exports` key of their own.
- **The split reaches a UI package alone.**

Full rule: .rule-library/code-quality/code-organization/component-files.md
