---
applyTo: '**/app/routes/**/*.tsx'
description:
  'A component a frontend route module declares is named for what it renders, never with a Route
  suffix'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/code-quality/react-router/route-component-names.md by `yarn rules:build` — edit the library file, never this one -->

# Route Component Names

A component a module under a frontend's `app/routes/` folder declares is named for what it renders,
and its name never ends in `Route`.

- **The rule reaches every component the route module declares**: its default export and every other
  component in the file.
- **A name never ends in `Route`**, because the folder the module sits in already says it is a
  route.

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

- **Where the plain name belongs to a component the module imports and renders, the route component
  takes the `Page` suffix**, never `Route`.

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

- **React Router's generated `Route` namespace is not a name the module declares**, so
  `Route.ComponentProps`, `Route.LoaderArgs` and its other members stay as they are.
