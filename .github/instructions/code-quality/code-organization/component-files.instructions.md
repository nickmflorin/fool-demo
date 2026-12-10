---
applyTo: 'apps/pantry-console/**/*.ts,apps/pantry-console/**/*.tsx,apps/pantry-console/**/*.mts,apps/pantry-console/**/*.cts,packages/auth/**/*.ts,packages/auth/**/*.tsx,packages/auth/**/*.mts,packages/auth/**/*.cts,packages/cms/**/*.ts,packages/cms/**/*.tsx,packages/cms/**/*.mts,packages/cms/**/*.cts,apps/kitchen/**/*.ts,apps/kitchen/**/*.tsx,apps/kitchen/**/*.mts,apps/kitchen/**/*.cts,apps/cookbook/**/*.ts,apps/cookbook/**/*.tsx,apps/cookbook/**/*.mts,apps/cookbook/**/*.cts,ui/**/*.ts,ui/**/*.tsx,ui/**/*.mts,ui/**/*.cts'
description:
  'Every .tsx file is a component file exporting one component and only types beside it, a set
  rendered per member is a component and never an exported record of components; no folder stands in
  for a component, and a folder of components is a group with no index file unless a UI package
  exports it or it is a submodule of a group a UI package exports; a UI package may split a bucket
  too large for one exports entry into submodules each exported on its own'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/code-quality/code-organization/component-files.md by `yarn rules:build` — edit the library file, never this one -->

# Component Files and Folders

This rule sets what a component file is, what it may export, and how components are grouped into
folders. What a component file is named is
`docs/wiki/practices/code-quality/code-organization/file-names.md`.

## A Component File Exports One Component

A **component file** is a file that exports a React component.

- **Every `.tsx` file is a component file**, apart from the files a framework or a tool shapes,
  below. A `.tsx` file never exports a utility, a hook, a constant, a record, a map, a context or
  any other value in place of a component: each of those is a `.ts` module.
- **A `.ts` file that exports a component is a component file too.** A component that renders no JSX
  (one that runs an effect and returns `null`) may sit in one, named in PascalCase like any other.
- **A component file exports exactly one component.** A file exporting two is disallowed whatever
  its extension, and the second component moves to a file of its own.
- **Beside that component, a component file exports types and nothing else**: its props interface,
  named `[Name]Props` for the component per `docs/wiki/practices/ui/components/placement.md`, and
  any type its consumers name.
- **A constant, a helper, a hook, a context or a variants function a consumer needs lives in a `.ts`
  module of its own**, because React Refresh reloads whole any module that exports a value beside
  its component.

```tsx
// Correct: one component, and the type its consumers name.
export interface TabButtonProps {
  readonly label: string;
}

export const TabButton: FC<TabButtonProps> = ({ label }) => <button>{label}</button>;
```

```tsx
// Disallowed: a second component exported beside the first.
export const TabButton: FC<TabButtonProps> = ({ label }) => <button>{label}</button>;
export const TabButtonGroup: FC<TabButtonGroupProps> = ({ children }) => (
  <div role='tablist'>{children}</div>
);

// Disallowed: a value exported beside the component, so every edit reloads the module whole.
export const TabButtonSizes = ['sm', 'md', 'lg'] as const;
export const TabButton: FC<TabButtonProps> = ({ label }) => <button>{label}</button>;
```

- **A component file may hold without exporting it a constant only it reads**, and a module-local
  component that owns one element of its consumer, declared above its first use per
  `docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/components.md`.

Lint holds none of these limits in full: `react-refresh/only-export-components`
(`tooling/eslint/src/configs/base/react.mjs`) runs with `allowConstantExport: true`, so it accepts
an exported constant this rule does not, and it reports nothing in a `.tsx` file that neither
exports nor declares a component, so a utility `.tsx` passes it. `react/no-multi-comp` runs with
`ignoreStateless: true`, so it counts class components only.

- **Every limit is applied while the file is written.**

### A Set Rendered per Member Is a Component

- **Where each member of a set renders differently, the rendering is one component that takes the
  member as a prop, and every consumer renders it in JSX**: `<OrderStatusIcon status={status} />`.
- **Never export a record keyed by a set whose values are components or elements**
  (`Record<OrderStatus, ReactElement>`, `Record<OrderStatus, LucideIcon>`,
  `Record<Variant, ComponentType<BadgeProps>>`), from a `.tsx` or a `.ts` file, and never as a field
  of a model record keyed by the set.
- **That component's file may hold, unexported, a record of components keyed by the set**, such as
  `{ pending: Clock, ... }`, and render the member's entry. How the record is typed is
  `.rule-library/code-quality/typescript/exhaustiveness/union-keyed-lookup-records.md`.

```typescript
// order-status.ts
export type OrderStatus = 'cancelled' | 'pending' | 'shipped';
```

```tsx
// OrderStatusIcon.tsx
// Correct: one component takes the member, and the record of icons stays inside its file.
const Icons: Record<OrderStatus, LucideIcon> = {
  cancelled: CircleX,
  pending: Clock,
  shipped: Truck,
};

export interface OrderStatusIconProps {
  readonly status: OrderStatus;
}

export const OrderStatusIcon: FC<OrderStatusIconProps> = ({ status }) => {
  const Icon = Icons[status];
  return <Icon aria-hidden />;
};

// order-status-icons.tsx
// Disallowed: a utility .tsx exports a record of elements, so each consumer indexes a map instead
// of rendering a component.
export const OrderStatusIcons: Record<OrderStatus, ReactElement> = {
  cancelled: <CircleX aria-hidden />,
  pending: <Clock aria-hidden />,
  shipped: <Truck aria-hidden />,
};
```

### The Files a Framework or a Tool Shapes

Each of these `.tsx` files exports the names its framework or tool reads, and nothing else:

- **A spec file** (`*.test.tsx`, `*.spec.tsx`) is outside this rule.
- **A Storybook stories file** (`*.stories.tsx`) exports what Component Story Format reads: a
  default meta object and one named story per state.
- **A React Router route module, `root.tsx` included,** exports its default component, the
  `ErrorBoundary`, `HydrateFallback` and `Layout` components, and the non-component names the
  `allowExportNames` option of `react-refresh/only-export-components` lists (`loader`, `action`,
  `meta`, `links` and the rest). Anything else it needs lives in a module of its own.
- **An entry module** exports what its host calls, or nothing: React Router's `entry.client.tsx` and
  `entry.server.tsx` (its default request handler, `streamTimeout` and `handleError`), and a Vite
  entry such as the auth theme's `main.tsx`.
- **A file a tool regenerates** keeps the tool's shape: Themekit's `kc.gen.tsx`, and the shadcn
  CLI's files below.

### The Files the shadcn CLI Generates

- **A file the shadcn CLI generates keeps the CLI's shape**: it may export several components
  (`dropdown-menu.tsx` exports `DropdownMenu`, `DropdownMenuItem` and the rest) and a value beside
  them (`button.tsx` exports `buttonVariants`).
- **The exception covers the generated files**, in the folder the `ui` alias in the workspace's
  `components.json` names, and a hand-written placeholder there that re-exports what its generated
  file would export.
- **A component written by hand in that folder follows this rule.**

## No Folder Stands In for a Component

A **component folder** is a folder whose index file is a component: an `index.tsx` that implements
one, or an `index.ts` that re-exports one.

- **A component folder is disallowed in every workspace, UI packages included.**

```text
Disallowed: the folder is the component, and its children sit inside it.
  MyComponent/
  ├── index.tsx
  ├── MyComponentChild.tsx
  └── MyComponentOtherChild.tsx
```

## A Folder of Components Is a Group

- **Where components are grouped into folders, the folder is a group** (a category that holds
  components), never a component itself.
- **A large component with many pieces gets a hyphen-case group folder named for it**, and each
  piece is a component file inside it.

```text
Correct: the group holds the component and its pieces, each a component file of its own.
  features/<domain>/components/forms/my-large-form/
  ├── MyLargeForm.tsx
  ├── MyLargeFormSubForm.tsx
  └── MyLargeFormActions.tsx
```

- **A group folder carries no index file, apart from the two _The Index a UI Package Exports_
  admits**: an `index.ts` in `my-large-form/` re-exporting `./MyLargeForm` is a component folder
  under another name.
- **A consumer imports the component file it needs by its own path.**

```text
Disallowed: the index turns the group back into a component folder.
  features/<domain>/components/forms/my-large-form/
  ├── index.ts                       re-exports ./MyLargeForm
  ├── MyLargeForm.tsx
  └── MyLargeFormSubForm.tsx
```

## The Index a UI Package Exports

- **The index files a tree of components may hold are the one a UI package's `package.json`
  `exports` entry resolves to, and the index of a submodule inside the group it exports.** The
  exported index exports a domain or a group of primitives as one subpath: every domain as
  `./features/<domain>`, per `docs/wiki/practices/monorepo/structure/ui-workspaces/features.md`.
- **That index re-exports each component from its own file, and a submodule through the submodule's
  own index**, and no other folder of components beneath it carries an index of its own. A split
  bucket's index re-exports none of its submodules, per _A UI Package's Bucket Split Into Exported
  Submodules_ below.

- **In a frontend**, no folder of components carries an index file. Whether the feature domain does
  is `docs/wiki/practices/monorepo/structure/ui-workspaces/features.md`.
- **In a UI package**, a folder of components carries none unless a manifest export resolves to it
  or it is a submodule of the group that export resolves to.

- **A module's member folders are not folders of components**, and carry the `index.ts`
  `docs/wiki/practices/code-quality/code-organization/modularization.md` gives them, apart from
  `hooks/`, whose index is
  `docs/wiki/practices/code-quality/code-organization/hooks/hook-barrels.md`.

### A Submodule of an Exported Group

- **In a UI package, a group whose index a manifest `exports` entry resolves to may hold a
  submodule**: a hyphen-case folder of components on one subject within the group.
- **A set of related component files earns the submodule**, per
  `docs/wiki/practices/code-quality/code-organization/modularization.md`: several non-supplementary
  files that relate to each other more than to the group's other files.
- **A folder for one component is never a submodule**, and its index makes it a component folder. A
  folder for one large component and its pieces stays a group folder with no index file, per the
  section above.

```text
Correct: three line-item components relate to each other more than to the group's other files.
  src/components/orders/
  ├── index.ts
  ├── OrderSummary.tsx
  └── line-items/
      ├── index.ts
      ├── LineItemList.tsx
      ├── LineItemRow.tsx
      └── LineItemTotals.tsx

Disallowed: the folder holds one component, so its index is a component folder's.
  src/components/orders/
  ├── index.ts
  ├── OrderSummary.tsx
  └── line-items/
      ├── index.ts
      └── LineItemList.tsx
```

- **The submodule carries an `index.ts` of its own, which is its public surface.**
- **The group's index re-exports the submodule through that index, never from a file inside it**,
  per `docs/wiki/practices/code-quality/code-organization/submodule-exports.md`: a wildcard where
  the two expose the same names, and a named subset where they differ.

```typescript
// src/components/orders/index.ts
// Correct: the submodule is reached through its own index.
export { OrderSummary } from './OrderSummary';
export * from './line-items';

// Disallowed: the group's index reaches past the submodule's index into one of its files.
export { OrderSummary } from './OrderSummary';
export { LineItemList } from './line-items/LineItemList';
```

- **The submodule's index exports only what a consumer outside the package is meant to use.** A part
  only the submodule's own files render stays out of it, and a file inside the submodule imports
  that part by its relative path.

```typescript
// src/components/orders/line-items/index.ts, where only LineItemList renders LineItemRow.
// Correct: the index names the components consumers render.
export { LineItemList } from './LineItemList';
export { LineItemTotals } from './LineItemTotals';

// Disallowed: the index also exports a part only the submodule's own files render.
export { LineItemList } from './LineItemList';
export { LineItemRow } from './LineItemRow';
export { LineItemTotals } from './LineItemTotals';
```

- **The submodule gets no `exports` entry of its own on that ground alone**, so the consumer's
  import path stays the group's.

```text
Correct: the manifest exports the group, and a consumer imports LineItemList from it.
  "./components/orders": "./src/components/orders/index.ts"

Disallowed: the submodule gets a subpath of its own only because it carries an index.
  "./components/orders": "./src/components/orders/index.ts"
  "./components/orders/line-items": "./src/components/orders/line-items/index.ts"
```

### A UI Package's Bucket Split Into Exported Submodules

- **In a UI package, a top-level bucket under `src/components/` may be split into submodules where
  its one index would export so much that importing it as a single `exports` entry bloats a
  consumer's bundle.** The split is decided per bucket, on that size concern alone, and is never the
  default.
- **Each submodule of a split bucket takes an `exports` key of its own, pointing at its own index**,
  as `"./components/<bucket>/<submodule>": "./src/components/<bucket>/<submodule>/index.ts"`.
- **A submodule nested inside a split submodule carries an index that its parent submodule
  re-exports, and takes no `exports` key of its own**, as a submodule of any exported group does.

```text
Correct: the charts bucket is split, so each of its submodules has a key, and the submodule nested
in series is reached through series.
  "./components/charts": "./src/components/charts/index.ts"
  "./components/charts/series": "./src/components/charts/series/index.ts"
  "./components/charts/distribution": "./src/components/charts/distribution/index.ts"

Disallowed: the submodule nested in series takes a key of its own beside its parent's.
  "./components/charts": "./src/components/charts/index.ts"
  "./components/charts/series": "./src/components/charts/series/index.ts"
  "./components/charts/series/sparks": "./src/components/charts/series/sparks/index.ts"
  "./components/charts/distribution": "./src/components/charts/distribution/index.ts"
```

- **The bucket's index keeps the bucket's key and exports only what sits at the bucket's top
  level**: its top-level component files, and its top-level `hooks/`, types and context. It never
  re-exports a split submodule.

```typescript
// ui/acme/src/components/charts/index.ts, in a split bucket.
// Correct: the bucket's index exports its top-level files alone.
export { ChartLegend } from './ChartLegend';
export { ChartTooltip } from './ChartTooltip';

// Disallowed: the bucket's index re-exports a split submodule, so its key loads that submodule too.
export { ChartLegend } from './ChartLegend';
export { ChartTooltip } from './ChartTooltip';
export * from './series';
```

- **A split submodule may hold its own `hooks/`, `context.ts`, `types.ts` and nested submodules**,
  as any module does.
- **A bucket that is not split keeps the form the section above sets**: its submodules are
  re-exported through the bucket's index and take no `exports` key of their own.
- **The split reaches a UI package alone.** A frontend's bucket carries no index and is never split,
  per `docs/wiki/practices/ui/components/flat-component-buckets.md`.

## Applying the Convention

The legacy forms are a file that exports a second component or a value beside its component, a
`.tsx` file that exports a utility, a hook, a constant or a record in place of a component, an
exported record of components or elements, a component folder, and a group folder with an index file
that no manifest export resolves to and that is no submodule of an exported group.
