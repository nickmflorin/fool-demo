<!-- Rule-sync: fdbc9bf2f87b -->

# Route Component Names

This page decides what a component declared in a frontend's route module is called: it is named for
what it renders, its name never ends in `Route`, and it takes `Page` where the plain name is already
taken by a component it renders.

## Content

A route module is a file under a frontend's `app/routes/` folder, which React Router reads as a
route. Its default export is the route component, and the module can declare further components
beside it. Each of those components carries a name that a reader meets away from the file: in the
component tree React's developer tools draw, in an error's component stack, and in a search across
the repository.

### What Belongs Here

This page sets the name of every component a route module declares, and the one suffix such a name
may take.

### What Does Not

Two neighboring subjects have pages of their own:

- **How a module-scope constant or a local is cased**:
  [Variable Naming](../style/variable-naming.md)
- **What a file is called**: [File Names](../code-organization/file-names.md)

## A Route Component Is Named for What It Renders

A name ending in `Route` restates where the file sits. The module is under `app/routes/`, so every
reader who opened it already knows it is a route, and the suffix tells them nothing they lack. Away
from the file, in a component stack or the developer tools' tree, the suffix crowds out the part of
the name that identifies the screen: a stack of `SavedItemsRoute`, `OrderDetailRoute` and
`SettingsRoute` reads as three routes before it reads as three screens.

```tsx
// Correct: the name says what the route renders.
const SavedItems: FC<Route.ComponentProps> = ({ loaderData }) => (
  <ItemList items={loaderData.items} />
);

export default SavedItems;

// Disallowed: the suffix restates the folder the module sits in.
const SavedItemsRoute: FC<Route.ComponentProps> = ({ loaderData }) => (
  <ItemList items={loaderData.items} />
);

export default SavedItemsRoute;
```

The rule reaches every component the module declares, not only the default export. A helper
component in the same file is not a route at all, so a `Route` suffix on it states something false,
and a reader who meets it in a stack looks for a route module that does not exist.

## The `Page` Suffix Where the Plain Name Is Taken

A route often renders a feature's component of the same subject, and that component already holds
the plain name. The route component then takes `Page`, which names what it is: the page that
composes the feature's component with the route's data. `Route` would name where it sits instead,
which is the defect the section above rules out.

```tsx
import { OrderDetail } from '~/features/orders';

// Correct: the imported component keeps the plain name, and the route takes `Page`.
const OrderDetailPage: FC<Route.ComponentProps> = ({ loaderData }) => (
  <OrderDetail order={loaderData.order} />
);

export default OrderDetailPage;

// Disallowed: the route takes `Route` to step around the imported name.
const OrderDetailRoute: FC<Route.ComponentProps> = ({ loaderData }) => (
  <OrderDetail order={loaderData.order} />
);

export default OrderDetailRoute;
```

Aliasing the import, as `import { OrderDetail as OrderDetailView }`, is the rejected alternative. It
frees the plain name for the route by renaming the feature's component inside one file, so one
component carries two names across the repository, and a search for either name finds only part of
its uses. The `Page` suffix leaves the shared component's name alone and changes only the name the
route module owns.

## React Router's Generated `Route` Namespace

React Router generates a `Route` namespace of types for each route module, such as
`Route.ComponentProps` and `Route.LoaderArgs`. The module imports that namespace and declares
nothing in it, so the rule does not reach it, and its members stay as React Router names them.
