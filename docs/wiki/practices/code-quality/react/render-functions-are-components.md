<!-- Rule-sync: 992b0c9aca11 -->

# Render Functions Are Components

Whatever produces JSX is a component: it takes props, and it is rendered as an element. A function
that returns a React node and is called for its result, whether or not it takes arguments, is a
component React never sees, and the code that calls it gives up everything React does for a
component. Choosing between renderings by a member of a finite set follows from the same principle:
the choice is a record of components keyed by the set, and the chosen one renders as an element.

```tsx
interface OrderCardProps {
  readonly children: ReactNode;
  readonly order: Order;
}

// Disallowed: a function takes positional arguments and returns a node, and the card calls it.
const summaryOf = (order: Order, children: ReactNode): ReactNode =>
  order.items.length > 0 ? <OrderItemList items={order.items} /> : children;

const OrderCard: FC<OrderCardProps> = ({ children, order }) => (
  <article>{summaryOf(order, children)}</article>
);

// Correct: the function is a component, and the card renders it as an element.
const OrderSummary: FC<OrderCardProps> = ({ children, order }) =>
  order.items.length > 0 ? <OrderItemList items={order.items} /> : children;

const OrderCard: FC<OrderCardProps> = ({ children, order }) => (
  <article>
    <OrderSummary order={order}>{children}</OrderSummary>
  </article>
);
```

## Why a Called Function Is Not a Component

React's own rules state the requirement directly. The page
[React calls Components and Hooks](https://react.dev/reference/rules/react-calls-components-and-hooks)
says: "Components should only be used in JSX. Don't call them as regular functions. React should
call it." A function that returns a node and is called during another component's render is a
component in every respect but this one, so it loses what that page lists, which the subsections
below take in turn:

1. **Identity in the tree**: React holds state for a component at its position in the tree
2. **Skipping unchanged work**: React can skip a component whose inputs have not changed
3. **Tooling**: React's developer tools introspect the components React knows about
4. **Named inputs**: a component takes one props object, read by name

### Identity in the Tree

React ties a component's state to where that component sits in the tree it renders. The page
[Preserving and Resetting State](https://react.dev/learn/preserving-and-resetting-state) says that
"React associates each piece of state it's holding with the correct component by where that
component sits in the render tree." A called function has no position of its own: React renders the
caller, and the function's output is part of the caller's return. It cannot hold state under its own
name, and a hook it calls runs as part of the caller's render, where calling it inside a loop or a
condition breaks the Rules of Hooks, a hazard the React page names for components called directly.

### Skipping Unchanged Work

React decides which components need to render again and skips the rest, which the React page lists
as "more efficient reconciliation". [`memo`](https://react.dev/reference/react/memo) "lets you skip
re-rendering a component when its props are unchanged." Both work on components rendered as
elements. A called function runs every time its caller renders, whatever its arguments, because
React never sees a boundary there to skip.

### Tooling

The React page names "a better debugging story" among the reasons: React can build developer tools
that introspect the components it is aware of. A called function is not one of them, so a reader
inspecting the rendered tree finds the caller and never the function that produced the markup.

### Named Inputs

A component takes one argument. The page
[Passing Props to a Component](https://react.dev/learn/passing-props-to-a-component) says "React
component functions accept a single argument, a `props` object", and each prop is read by its name.
A function's positional arguments carry no names at the call site, so `summaryOf(order, children)`
says less than `<OrderSummary order={order}>{children}</OrderSummary>`, and adding a third input
reorders every call.

## A Helper Declared in a Component's Body

A function needs no arguments to fall under the rule. A helper declared in a component's body that
takes none and closes over the component's props, such as `const renderHeader = () => (...)` called
as `renderHeader()`, returns a node and is called for its result, so it loses everything
[Why a Called Function Is Not a Component](#why-a-called-function-is-not-a-component) lists. Its
inputs are not even positional: it captures them from the enclosing scope, so the call site names
none of them. A route component is no exception, since it is a component like any other.

The replacement takes what the helper closed over as props, and it is declared at module scope,
never inside the body it was lifted from. A component declared in a body is a new component type on
every render of its parent, which
[Nested Component Declarations](./re-renders/nested-component-declarations.md) rules out for every
component.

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

Wrapping the helper in `useCallback` changes nothing. The
[`useCallback` reference](https://react.dev/reference/react/useCallback) says it lets a component
"cache a function definition between re-renders": it keeps the function's identity, and unlike
`useMemo` it never calls the function or caches what the function returns. The same page names the
two cases where that identity pays, a function passed as a prop to a component wrapped in `memo` and
a function another Hook depends on, and says "There is no benefit to wrapping a function in
`useCallback` in other cases." A render helper is neither case: the parent calls it on every render,
so the cached function runs every time and builds its markup again, and nothing ever compares the
identity `useCallback` preserved.

## A Choice by a Finite Set Is a Record of Components

A function that switches on a set's member and returns a node is the same defect in another shape:
each branch is markup produced by a call. A record keyed by the set, whose values are components,
keeps every rendering a component. The record is typed as `Record<Set, FC<Props>>`, so a member
added to the set fails to compile until the record names its component, which is the exhaustiveness
the switch was written for. The chosen component is read into a PascalCase binding and rendered as
an element.

```tsx
enum ShippingMethod {
  Courier = 'courier',
  Pickup = 'pickup',
}

interface ShippingDetailsProps {
  readonly order: Order;
}

// Disallowed: the function switches and returns a node, so each rendering is a call.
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

## What It Costs

Each function that becomes a component gains a props interface and a name, so a file carries one
more declaration than the function did. That name is what the markup is, and it is the one place a
reader, a test or the developer tools can find it. A record of components asks every member's
rendering to take the same props, which is the contract a switch over the same set already implied
without stating it.

## What It Rules Out

The rule reaches a function that returns a node and is called for its result, wherever it is
declared. Three neighbors stay outside it:

- **A function returning a value that is not a node**: a string, a number, a boolean, a class list
  or an id stays a function. Whether a function whose every result is rendered as text should be a
  component is [Text Formatters Are Components](./text-formatters-are-components.md).
- **A callback the element's own API takes, written inline**: the callback of `Array.prototype.map`
  in a component's return, and a render prop a library defines, such as the `render` of
  react-hook-form's `Controller`. The API calls it, and the elements it returns are components
  already.
- **A spec's render helper**: [Spec Structure](../testing/spec-structure.md) governs it.

A component declared inside another component's body is a separate defect, because it remounts on
every render, and [Nested Component Declarations](./re-renders/nested-component-declarations.md)
covers it. A function called inside a component's body never remounts anything, since React never
sees it as a type, which is the reason it is ruled out here instead.
