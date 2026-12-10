---
description:
  'A function that returns a React node is a component declared at module scope and rendered as an
  element, never a function called for its result, whether or not it takes arguments, and a choice
  of rendering by a finite set is a record of components keyed by the set'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.components', 'correctness.react']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/render-functions-are-components.md -->

# Render Functions Are Components

Whatever produces JSX is a component that takes props and is rendered as an element, or it is JSX
written in a component's own return. A function that returns a React node is never written and
called for its result, whether or not it takes arguments.

## A Function Returning a Node Becomes a Component

- **Never write a function that returns a React node and then call it as a function**, whether or
  not it takes arguments, as in `contentOf(children, errors)`, `renderRow(item)`, `messageOf(error)`
  or `renderHeader()` where the result is JSX.
- **The ban holds wherever the function is declared**: at module scope, in another module, or inside
  a component's body, with or without `useCallback`.
- **The replacement is a component with a props interface, rendered as an element**: the function's
  arguments, and every value it closed over, become named props, and the call becomes
  `<Row item={item} />`.
- **A node the replacement needs from its caller arrives as a prop**, `children` or a
  `ReactNode`-typed prop, never as a positional argument.

```tsx
interface OrderCardProps {
  readonly children: ReactNode;
  readonly order: Order;
}

// Disallowed: a module-scope function takes positional arguments and returns a node, and the
// component calls it for its result.
const summaryOf = (order: Order, children: ReactNode): ReactNode =>
  order.items.length > 0 ? <OrderItemList items={order.items} /> : children;

const OrderCard: FC<OrderCardProps> = ({ children, order }) => (
  <article>{summaryOf(order, children)}</article>
);

// Correct: the function is a component, its arguments are its props, and the card renders it as an
// element.
const OrderSummary: FC<OrderCardProps> = ({ children, order }) =>
  order.items.length > 0 ? <OrderItemList items={order.items} /> : children;

const OrderCard: FC<OrderCardProps> = ({ children, order }) => (
  <article>
    <OrderSummary order={order}>{children}</OrderSummary>
  </article>
);
```

- **A helper declared in a component's body that takes no arguments and closes over the component's
  props is the same defect**, as `const renderHeader = () => (...)` called as `renderHeader()`. A
  route component is reached as much as any other component.
- **The component that replaces such a function is declared at module scope, never inside the body
  it was lifted from**, which
  `docs/wiki/practices/code-quality/react/re-renders/nested-component-declarations.md` requires of
  every component.

```tsx
interface OrderPageProps {
  readonly order: Order;
}

// Disallowed: a helper in the page's body takes no arguments, closes over the page's props, and is
// called for its result.
const OrderPage: FC<OrderPageProps> = ({ order }) => {
  const renderHeader = () => (
    <header>
      <h1>{order.title}</h1>
    </header>
  );
  return <main>{renderHeader()}</main>;
};

// Disallowed: the helper became a component, but it is declared in the page's body, so every
// render of the page declares a new component type.
const OrderPage: FC<OrderPageProps> = ({ order }) => {
  const OrderHeader: FC = () => (
    <header>
      <h1>{order.title}</h1>
    </header>
  );
  return (
    <main>
      <OrderHeader />
    </main>
  );
};

// Correct: the component is declared at module scope, and the value it closed over arrives as a
// prop.
const OrderHeader: FC<OrderPageProps> = ({ order }) => (
  <header>
    <h1>{order.title}</h1>
  </header>
);

const OrderPage: FC<OrderPageProps> = ({ order }) => (
  <main>
    <OrderHeader order={order} />
  </main>
);
```

## A Choice of Rendering by a Finite Set Is a Record of Components

- **Choosing a rendering by a member of a finite set is a record whose values are components, keyed
  by the set**, typed as `Record<Set, FC<Props>>`.
- **The chosen component is read from the record into a PascalCase binding and rendered as an
  element**, as `const Details = ShippingDetails[method]` followed by `<Details {...props} />`.
- **Never write a function that switches on the member and returns a node**, whether it is called as
  a function or passed as a value.

```tsx
enum ShippingMethod {
  Courier = 'courier',
  Pickup = 'pickup',
}

interface ShippingDetailsProps {
  readonly order: Order;
}

// Disallowed: a function switches on the member and returns a node, so each rendering is a call
// rather than a component.
const renderShippingDetails = (method: ShippingMethod, order: Order): ReactElement => {
  switch (method) {
    case ShippingMethod.Courier:
      return <CourierDetails order={order} />;
    case ShippingMethod.Pickup:
      return <PickupDetails order={order} />;
  }
};

const OrderShipping: FC<OrderShippingProps> = ({ method, order }) => (
  <section>{renderShippingDetails(method, order)}</section>
);

// Correct: the record maps each member to a component, and the chosen one renders as an element.
const ShippingDetails: Record<ShippingMethod, FC<ShippingDetailsProps>> = {
  [ShippingMethod.Courier]: CourierDetails,
  [ShippingMethod.Pickup]: PickupDetails,
};

const OrderShipping: FC<OrderShippingProps> = ({ method, order }) => {
  const Details = ShippingDetails[method];
  return (
    <section>
      <Details order={order} />
    </section>
  );
};
```

## What the Rule Does Not Reach

- **A function that returns a value that is not a node stays a function**: a string, a number, a
  boolean, a class list or an id. Whether a function whose every result is rendered as text is a
  component is `docs/wiki/practices/code-quality/react/text-formatters-are-components.md`.
- **A callback written inline in JSX that the element's own API takes stays a callback**: the
  callback of `Array.prototype.map` in a component's return, and a render prop a library defines,
  such as the `render` of react-hook-form's `Controller` or the render function of React Router's
  `Await`.

```tsx
// Disallowed: the map callback is a named function that returns a node, so it is a render
// function handed to `map`.
const renderItem = (item: OrderItem): ReactElement => <OrderItemRow item={item} key={item.id} />;

const OrderItemList: FC<OrderItemListProps> = ({ items }) => <ul>{items.map(renderItem)}</ul>;

// Correct: the map callback is written inline in the return, and the element it returns is a
// component.
const OrderItemList: FC<OrderItemListProps> = ({ items }) => (
  <ul>
    {items.map(item => (
      <OrderItemRow item={item} key={item.id} />
    ))}
  </ul>
);
```

- **A component itself is not reached**: a component returns a node, and React calls it.
- **A spec file is not reached.** A render helper in a spec is
  `docs/wiki/practices/code-quality/testing/spec-structure.md`'s.

## Applying the Convention

- **An existing render function converts in a change that already edits it, never in a sweep**, per
  `docs/wiki/practices/workflow/change-scope.md`.
- **No lint rule catches the form**, so it is applied while the code is written.
