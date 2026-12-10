<!-- Rule-sync: dcc694d7a100 -->

# An Effect Is a Last Resort, Never a Workaround for Tree Structure

An effect synchronizes React with a system outside React, and it is never control flow and never a
way around where state, props or a component sit in the tree.

## Content

An effect is the boundary between React and everything else. Something with its own lifecycle (a
browser API, a third-party widget, a socket) has to be started, kept in step and torn down, and
React has no other way to do it. That is the whole of an effect's job, which is why it is the last
tool reached for rather than the first.

Every effect written for a cause **inside** React is a second copy of a decision React already made,
running one commit late. The symptoms are always the same: a render with the stale value, a second
render after the effect, and two pieces of state that disagree in between. The effect also hides the
data flow: a reader tracing why a value changed follows it out through a dependency array and a
setter, rather than reading it where it is used.

The most tempting misuse is the effect that bridges the tree. A value lives in one component, the
component that needs it sits somewhere it cannot read it during render, and an effect carries the
value across after commit. The effect works, which is what makes it dangerous: it turns a defect in
where state lives into a recurring cost at runtime, and it leaves the defect in place for the next
component that needs the same value.

### What Belongs Here

This page sets when an effect is warranted at all, what is fixed instead of writing one, and where
every value or action that is not an effect's belongs.

### What Does Not

Four neighboring subjects have pages of their own:

- **How a subscribing effect tears down, and when `useSyncExternalStore` replaces it**:
  [Effect Subscription Teardown](./effect-subscription-teardown.md)
- **Resetting state when something changes**: [Effect State Resets](./effect-state-resets.md)
- **Running an event's side effect in its handler**: [Event Side Effects](./event-side-effects.md)
- **Deriving a value during render**: [Derived Values](../re-renders/derived-values.md)

## The Structure Is Fixed Instead of Bridged

Where the state hierarchy, the nesting of the DOM or the React tree, or where state and props are
available makes an effect seem necessary, the structure is the defect. Each structural cause has a
fix that removes the need for the effect rather than paying for it on every commit:

- **The state is owned below or beside the component that reads it**: lift the state to the common
  owner, so both read it in render.
- **The consumer sits outside the provider whose value it reads**: move the consumer into the
  provider's tree, so it reads the context directly.
- **The consumer has to render in another part of the DOM**: render into that part through a portal
  slot. A portal places the DOM wherever it has to go and keeps the component in the React tree it
  reads from, so the DOM position stops dictating the data flow.
- **A component has to act when another one's event happens**: the event source exposes an `onX`
  callback, per [Hook Event Callbacks](../custom-hooks/hook-event-callbacks.md), so the reaction
  runs at the event rather than one commit after it.
- **A value follows from props or state**: derive it during render, per
  [Derived Values](../re-renders/derived-values.md), and store a component's own state relative to
  what changed, per [Effect State Resets](./effect-state-resets.md).
- **A subtree's state has to reset**: key the subtree, per
  [Effect State Resets](./effect-state-resets.md), and React remounts it.

The example puts a cart's item count in a page header that sits outside the cart's provider. The
disallowed form bridges the gap with a child whose only job is an effect; both correct forms remove
the gap:

```tsx
interface ItemCountReporterProps {
  readonly onItemCountChange: (itemCount: number) => void;
}

// Disallowed: the header sits outside the provider's tree, so a child inside it relays the count
// out through an effect, and the header shows the stale count for one commit after every change.
const ItemCountReporter: FC<ItemCountReporterProps> = ({ onItemCountChange }) => {
  const { itemCount } = useCart();
  useEffect(() => {
    onItemCountChange(itemCount);
  }, [itemCount, onItemCountChange]);
  return null;
};

const CheckoutPage: FC = () => {
  const [itemCount, setItemCount] = useState(0);
  return (
    <>
      <PageHeader itemCount={itemCount} />
      <CartProvider>
        <ItemCountReporter onItemCountChange={setItemCount} />
        <CheckoutForm />
      </CartProvider>
    </>
  );
};
```

```tsx
// Correct: the provider wraps the header too, so the header reads the count in its own render.
const CartHeader: FC = () => {
  const { itemCount } = useCart();
  return <PageHeader itemCount={itemCount} />;
};

const CheckoutPage: FC = () => (
  <CartProvider>
    <CartHeader />
    <CheckoutForm />
  </CartProvider>
);

// Correct: where the count has to sit in the shell's header bar, it renders into the bar's slot
// through a portal, so it stays inside the provider's React tree.
const CartBadge: FC = () => {
  const { itemCount } = useCart();
  const headerSlot = useHeaderSlot();
  return headerSlot === null ? null : createPortal(<ItemCount value={itemCount} />, headerSlot);
};
```

The disallowed form costs more than the extra commit. The page now holds a copy of the count that
can disagree with the cart's, the reporter re-runs its effect whenever the page passes a new
callback, and nothing in `PageHeader` says where its prop comes from.

## A Notification After Commit Is Not an Exception

An effect that notifies a consumer after commit of a value derived during render, because the
consumer cannot derive it for itself, looks like a legitimate case: the value is real, no single
handler sees it change, and the consumer has no other way to learn it. It is exactly the bridge the
section above removes. The consumer cannot derive the value only because of where it sits relative
to the state the value comes from, and that is a fact about the tree, not about a system outside
React.

Admitting the notification as an exception would admit every bridge, since any of them can be
described as a consumer that cannot derive a value for itself. The fix is the same as for any other
bridge: move the state to where the consumer can read it, move the consumer to where the state is,
or render the consumer's DOM through a portal from inside the tree that holds the value.

## Where Each Value or Action Belongs

Where a value or an action belongs depends on what causes it, and only one cause calls for an
effect:

| The value or action                      | Belongs                                             | Rule                                                                 |
| ---------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------- |
| is computed from props or state          | In render                                           | [Derived Values](../re-renders/derived-values.md)                    |
| must reset when a prop changes           | In a `key`, or in state stored relative to the prop | [Effect State Resets](./effect-state-resets.md)                      |
| happens because an event occurred        | In that event's handler                             | [Event Side Effects](./event-side-effects.md)                        |
| is the data a route renders              | In the loader                                       | [Data Fetching Placement](../performance/data-fetching-placement.md) |
| tells an ancestor that something changed | Nowhere: the ancestor revalidates or reads the URL  | [Component Independence](../component-independence.md)               |
| mirrors a system outside React           | In an effect                                        | This page                                                            |

## The One Legitimate Effect

The one effect this page admits synchronizes React with a system outside React: a subscription, a
timer, an imperative DOM or browser API, or a third-party widget. It returns its teardown, per
[Effect Subscription Teardown](./effect-subscription-teardown.md), because the thing it started
outlives the component otherwise.

The test that confirms it is a single question: is there an event handler, or a callback from the
event source, at the point where the cause originates? Where there is, the work belongs there, and
an effect would only relay it. An effect stays only where no such place exists, which is true of a
system outside React and of nothing inside it.
