<!-- Rule-sync: 45db67de204e -->

# Component Files and Folders

This page argues what a component file is, why it exports one component and nothing but types beside
it, why no folder may stand in for a component, why a folder of components carries no index file
unless a UI package exports it or it is a submodule of a group a UI package exports, and when a UI
package splits a bucket into submodules exported one by one. These rules do not reach a test file: a
`*.test.*` or `*.spec.*` file is outside them.

## Content

The rules on this page share one concern: what gets loaded when a module imports a component. A file
that exports two components, a component file that exports a value, and a folder whose index is a
component each widen that set beyond the component asked for: the first and third by bundling things
the importer never named, the second by making React Refresh reload the whole module on every edit.
Each is cheap to avoid while the file is written and expensive to unwind once other modules depend
on its shape.

### What Belongs Here

This page sets what makes a file a component file, what it may export, how components are grouped
into folders, and where an index file may sit among them.

### What Does Not

Four neighboring subjects have pages of their own:

| Not this                                    | It goes here instead                                                  |
| ------------------------------------------- | --------------------------------------------------------------------- |
| What a component file is named              | [File Names](./file-names.md)                                         |
| Which folder a component belongs in         | [Component Placement](../../ui/components/placement.md)               |
| What one feature folder holds               | [Feature Anatomy](../../monorepo/structure/ui-workspaces/features.md) |
| How a component's props and shape are built | [Composition](../react/composition.md)                                |

## A Component File Exports One Component

A **component file** is a file that exports a React component. Every `.tsx` file is one, apart from
the files a framework or a tool shapes, which a section below lists. A `.tsx` file never exists to
hold a utility, a hook, a constant, a record, a map or a context: each of those is a `.ts` module.
The extension is then a promise a reader can trust from a file list alone, and a utility `.tsx` is
where a map of rendered elements hides from every rule that governs components.

The promise runs one way. A component that renders no JSX (one that runs an effect and returns
`null`) can live in a `.ts` file, and that file is a component file all the same, named in
PascalCase like any other, so no component escapes the rules on this page for its extension.

A component file exports exactly **one** component. A second component is a second file, because a
file exporting two has no name that is true, and because two components in one module cannot be
loaded apart: whichever a route imports, it receives both. A **lazy boundary** is the point where a
route loads a component through `lazy()` so that it leaves the route's initial bundle, and
[Bundle Splitting](../react/performance/bundle-splitting.md) shows what a second component in the
same module does to one.

### Only Types Beside the Component

Beside its component, a component file exports **types and nothing else**: the props interface,
which [Component Placement and Naming](../../ui/components/placement.md) names `[Name]Props` for the
component, and any type a consumer names. A constant, a helper, a hook, a context or a variants
function a consumer needs goes in a `.ts` module of its own.

The reason is the development loop rather than production. React Refresh swaps a changed module in
place, keeping its components' state, only when every export of that module is a component; a module
that exports anything else is reloaded whole, and the state of every component it defines is lost on
each save. A value exported beside a component therefore turns every edit to that component into a
full reset of whatever the developer was looking at. Types are erased before the module runs, so
they never reach that check.

```tsx
// Correct: one component, and the type its consumers name.
export interface TabButtonProps {
  readonly label: string;
}

export const TabButton: FC<TabButtonProps> = ({ label }) => <button>{label}</button>;
```

```tsx
// Disallowed: a value exported beside the component, so every edit reloads the module whole.
export interface TabButtonProps {
  readonly label: string;
}

export const TabButtonSizes = ['sm', 'md', 'lg'] as const;
export const TabButton: FC<TabButtonProps> = ({ label }) => <button>{label}</button>;
```

What the file holds without exporting it is its own business: a constant only it reads, and a
module-local component that owns one element of its consumer, declared above its first use per
[Extraction → Components](../style/commenting/jsdoc/extraction/components.md).

### Where the Linter Stops

`react-refresh/only-export-components` is `error` in `tooling/eslint/src/configs/base/react.mjs`,
and it is the rule that knows which modules React Refresh can swap in place. It runs with
`allowConstantExport: true`, though, which admits an exported constant this page does not, and a
workspace with a backlog grandfathers it. It also judges only a file that exports a component or
declares one locally, so a `.tsx` file that exports a map of rendered elements and no component
passes it untouched. `react/no-multi-comp` runs with `ignoreStateless: true`, which exempts every
function component from its count, so it reports a second class component and nothing else. The
limits on this page are therefore applied while the file is written rather than left to a report.

### A Set Rendered per Member Is a Component

Where each member of a set renders differently, as each order status shows its own icon, the
rendering is one component that takes the member as a prop, and every consumer renders it in JSX. An
exported record keyed by the set whose values are elements or components is ruled out, from a `.tsx`
or a `.ts` file alike, and so is such a field on a model record keyed by the set.

The record is ruled out because it hands each consumer a lookup instead of a component. Every caller
indexes the map and renders what it finds, so the props the icon takes, its accessible label and any
wrapper it needs are decided once per call site rather than once in the component. A record of
elements is worse still: each element is created when the module loads, whether or not a screen
shows it, and none can take a prop at the call site. A component taking the member is one name to
import, to test and to change, and React sees it in the tree.

The component may still hold a record of components keyed by the set, unexported, and render the
member's entry. Inside one file the record is the exhaustive lookup
[Exhaustiveness](../typescript/exhaustiveness.md) prefers to a conditional, and nothing outside the
file can read it:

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

A framework or a tool decides what a few `.tsx` files export, and each of them exports those names
and nothing else. The exemptions reach only what the framework or the tool forces:

| File                                                       | What it exports, and why                                                                                                |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| A spec, `*.test.tsx` or `*.spec.tsx`                       | Nothing this page governs: the test runner imports it, and no module does                                               |
| A Storybook stories file, `*.stories.tsx`                  | A default meta object and one named story per state, the shape Component Story Format reads                             |
| A React Router route module, `root.tsx` included           | Its components (default, `ErrorBoundary`, `HydrateFallback`, `Layout`) and the names the router reads, such as `loader` |
| An entry module (`entry.client.tsx`, `entry.server.tsx`)   | What its host calls, such as the server entry's request handler and `streamTimeout`, or nothing                         |
| A Vite entry, such as the auth theme's `main.tsx`          | Nothing: it mounts the application                                                                                      |
| A file a tool regenerates, such as Themekit's `kc.gen.tsx` | Whatever the tool writes, since the next build writes it again; the shadcn CLI's files are the next section's           |

A route module's own helpers are not among the names the router reads, so they live in modules of
their own like any other file's. The non-component names a route module may export are the ones
`allowExportNames` lists for `react-refresh/only-export-components` in
`tooling/eslint/src/configs/base/react.mjs`.

### The Files the shadcn CLI Generates

The shadcn CLI's output is the one exception. A generated file exports several components
(`dropdown-menu.tsx` exports `DropdownMenu`, `DropdownMenuItem` and the rest), and some export a
value beside them, as `button.tsx` exports `buttonVariants`. Splitting them would leave nothing at
the path the CLI writes the item to, so the next `shadcn add` writes the whole file there again, and
it would make each local copy harder to compare with the upstream component it was generated from,
so they keep the CLI's shape. The exception covers the generated files, in the folder the `ui` alias
in the workspace's `components.json` names, and a hand-written placeholder there that re-exports
what its generated file would export, since generated siblings import those names from that path; a
component written by hand in that folder follows every rule on this page.

## No Folder Stands In for a Component

A **component folder** is a folder whose index file is a component: an `index.tsx` that implements
one, or an `index.ts` that re-exports one. It is disallowed in every workspace, UI packages
included.

```text
Disallowed: the folder is the component, and its children sit inside it.
  MyComponent/
  ├── index.tsx
  ├── MyComponentChild.tsx
  └── MyComponentOtherChild.tsx
```

The shape is not wrong on the day it is written; it is wrong on the day something else needs a
child. The natural move then is to import `MyComponentChild` from inside `MyComponent/` rather than
to move it out and widen its scope, because the import is one line and the move is a refactor. From
then on the child cannot be loaded without the folder's index, and the index brings everything it
imports: its siblings, their dependencies, and the third-party libraries they pull in. Obtaining one
small component now costs the whole module, and a lazy boundary drawn around `MyComponent` to split
it out of a route's bundle no longer splits anything, because the route reaches it through the child
anyway.

There is a smaller cost that arrives on the first day. The import names the directory, so the file
that declares the component is called `index.tsx` in the editor tab, in the stack frame, in the
search result, and in every "go to file" list, where a dozen of them are indistinguishable. The
folder takes the component's name away from the file that declares it and gives it to a directory,
which is the one place nothing displays.

## A Folder of Components Is a Group

A folder of components is a group (a category that holds components), never a component itself. A
large component with many pieces gets a hyphen-case group folder named for it, and each piece is a
component file of its own inside it:

```text
Correct: the group holds the component and its pieces, each a component file.
  features/<domain>/components/forms/my-large-form/
  ├── MyLargeForm.tsx
  ├── MyLargeFormSubForm.tsx
  └── MyLargeFormActions.tsx
```

A group folder keeps the organizing benefit of a folder without its cost. Every piece is imported by
its own path, so a module that needs `MyLargeFormSubForm` names it and receives it alone, and the
day it is needed outside the form, moving it is a change to one path rather than an untangling.

A group folder carries no index file, apart from the two
[The Index a UI Package Exports](#the-index-a-ui-package-exports) admits, because an index is what
turns a group back into a component folder. An `index.ts` in `my-large-form/` re-exporting
`./MyLargeForm` is `MyLargeForm/index.tsx` under another name: the import names the folder, the
folder resolves to one entry, and a consumer after one piece loads the entry's graph.

```text
Disallowed: the index turns the group back into a component folder.
  features/<domain>/components/forms/my-large-form/
  ├── index.ts                       re-exports ./MyLargeForm
  ├── MyLargeForm.tsx
  └── MyLargeFormSubForm.tsx
```

## The Index a UI Package Exports

An index file is legitimate inside a tree of components where a UI package's `package.json`
`exports` entry resolves to it. A just-in-time UI package is compiled by the applications that
consume it, and it states what each of them may import by exporting a domain, or a group of
primitives, as one subpath, with every domain exported as `./features/<domain>`, which
[Feature Anatomy](../../monorepo/structure/ui-workspaces/features.md) states. There the index is the
package's contract with its consumers rather than a convenience, and it re-exports each component
from its own file, so the package's own modules still import one another by path. No folder of
components beneath that index carries one of its own, apart from a submodule of the group it
exports.

A frontend has no contract with consumers to state. Nothing imports an application's components from
outside it, so an index in a frontend's component tree serves only as the shortcut this page argues
against, and no folder of components there carries one; whether the feature domain does is
[Feature Anatomy](../../monorepo/structure/ui-workspaces/features.md). The same folder in a UI
package carries an index only where the manifest exports it or it is a submodule of the group the
manifest exports: it is the location of the folder, package or application, that decides, never the
folder's shape.

A module's member folders are not folders of components, and this page does not reach them. What
this page refuses is an index that re-exports components, because a component is what drags a bundle
along with it; [Modularization](./modularization.md) gives the member folders their `index.ts` and
fixes their names, and [Hook Barrels](./hooks/hook-barrels.md) decides the index of `hooks/`.

### A Submodule of an Exported Group

A group a UI package exports can grow a subject of its own: several component files that relate to
each other more than to the group's other files, the condition on which
[Modularization](./modularization.md) makes them a submodule. In a UI package that submodule is a
hyphen-case folder inside the group, and it carries an `index.ts` of its own. The index costs
nothing the group's index does not already cost, because a consumer reaches the submodule only
through the group's subpath and the package's own modules still import one another by path. A folder
for one component earns no submodule, since its index would make it a component folder, and a folder
for one large component and its pieces stays a group folder with no index.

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

The submodule's index is its public surface, so the group's index re-exports the submodule through
it and never from a file inside it, as [Submodule Exports](./submodule-exports.md) sets for every
module. Where the two indexes expose the same names the group takes the submodule's whole with a
wildcard, and where they differ it names the subset it exposes. Reaching past the submodule's index
would give its public surface a second definition, and the next component the submodule exposes
would have to be listed in both.

```typescript
// src/components/orders/index.ts
// Correct: the submodule is reached through its own index.
export { OrderSummary } from './OrderSummary';
export * from './line-items';

// Disallowed: the group's index reaches past the submodule's index into one of its files.
export { OrderSummary } from './OrderSummary';
export { LineItemList } from './line-items/LineItemList';
```

The submodule's index exports only what a consumer outside the package is meant to use. A part only
the submodule's own files render stays out of it, and the file that renders it imports it by its
relative path, so the package's contract never grows a component no consumer was meant to render.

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

Carrying an index does not earn the submodule an `exports` entry of its own. The manifest states
what a consumer imports, and a consumer of the submodule's components still imports them from the
group, so the import path a consumer writes does not change when a group grows a submodule.

```text
Correct: the manifest exports the group, and a consumer imports LineItemList from it.
  "./components/orders": "./src/components/orders/index.ts"

Disallowed: the submodule gets a subpath of its own only because it carries an index.
  "./components/orders": "./src/components/orders/index.ts"
  "./components/orders/line-items": "./src/components/orders/line-items/index.ts"
```

### A UI Package's Bucket Split Into Exported Submodules

A bucket's `exports` entry resolves to one index, so a consumer that imports one component through
it hands its bundler every module that index re-exports. The bundler keeps whatever it cannot prove
unused, and a just-in-time UI package declares its stylesheets as side effects, as
[UI Packages](../../monorepo/structure/packages/ui/contract.md) requires, so a component module that
imports a stylesheet stays in the consumer's bundle whether or not the consumer renders it. For a
bucket of a few components the cost is noise. For a bucket that has grown several subjects of its
own, the consumer pays for all of them to render one.

A UI package may therefore split such a bucket under `src/components/`: each submodule takes an
`exports` key of its own, pointing at its own index, and a consumer names the submodule it renders.
The split is decided bucket by bucket, on that size concern alone, and is never the default. Every
split adds keys a consumer has to know and moves the import path of each component it reaches, so a
bucket whose one index stays small keeps the one path, with its submodules re-exported through it as
the section above sets.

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

The split answers the size of one bucket and goes no deeper. A submodule nested inside a split
submodule is already one subject within one, so it keeps the default form: an index its parent
submodule re-exports, and no key of its own. A split submodule is a module like any other, so it may
hold its own `hooks/`, `context.ts`, `types.ts` and nested submodules.

The bucket keeps its own key for what sits at its top level: its top-level component files and its
top-level `hooks/`, types and context. Its index never re-exports a split submodule, because the
bucket's key would then resolve to the whole tree again, and a consumer importing one top-level
component through it would pay for every submodule the split was meant to set apart.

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

The split belongs to a UI package alone. An application has no `exports` map, nothing imports its
components from outside it, and its own modules import a component by its concrete path, per
[Browser Bundle Imports](./browser-bundle-imports.md), so no index stands between an importer and
the one component it names and no bundle is saved by splitting. A frontend's bucket therefore
carries no index and stays flat, as
[Flat Component Buckets](../../ui/components/flat-component-buckets.md) sets.

## Applying the Convention

These rules govern every new component file and folder. A file that exports a second component or a
value beside its component, a `.tsx` file that exports a utility, a hook, a constant or a record in
place of a component, an exported record of components or elements, a component folder, and a group
folder with an index file that no manifest export resolves to and that is no submodule of an
exported group are migration debt rather than precedent. Each moves into conformance when a change
already edits it, and none is swept for as a side effect of unrelated work.
