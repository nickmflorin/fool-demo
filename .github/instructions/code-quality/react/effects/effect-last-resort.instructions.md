---
applyTo: 'apps/pantry-console/**/*.ts,apps/pantry-console/**/*.tsx,apps/pantry-console/**/*.mts,apps/pantry-console/**/*.cts,packages/auth/**/*.ts,packages/auth/**/*.tsx,packages/auth/**/*.mts,packages/auth/**/*.cts,packages/cms/**/*.ts,packages/cms/**/*.tsx,packages/cms/**/*.mts,packages/cms/**/*.cts,apps/kitchen/**/*.ts,apps/kitchen/**/*.tsx,apps/kitchen/**/*.mts,apps/kitchen/**/*.cts,apps/cookbook/**/*.ts,apps/cookbook/**/*.tsx,apps/cookbook/**/*.mts,apps/cookbook/**/*.cts,ui/**/*.ts,ui/**/*.tsx,ui/**/*.mts,ui/**/*.cts'
description:
  'An effect is a last resort that synchronizes React with a system outside it, never control flow
  and never a workaround for where state, props or the tree sit'
---

<!-- Generated from .rule-library/code-quality/react/effects/effect-last-resort.md by `yarn rules:build` — edit the library file, never this one -->

# An Effect Is a Last Resort, Never a Workaround for Tree Structure

An effect is a method of last resort, and it is never control flow.

- An effect is never a way to invoke logic that cannot be called directly because of the state
  hierarchy, the DOM or React tree nesting, or where state or props are available in the tree.
- Where any of those makes an effect seem necessary, the structure is the defect and the structure
  is what gets fixed. The effect is never the workaround.
- An effect that hands a consumer, after commit, a value the consumer cannot reach during its own
  render is that workaround, and it is never an exception.

## The Structure Is Fixed Instead of Bridged

Each structural cause has its own fix:

- **The state is owned below or beside the component that reads it**: lift the state to the common
  owner.
- **The consumer sits outside the provider whose value it reads**: move the consumer into the
  provider's tree.
- **The consumer has to render in another part of the DOM**: render into that part through a portal
  slot, keeping the React tree.
- **A component has to act when another one's event happens**: the event source exposes an `onX`
  callback, per `docs/wiki/practices/code-quality/react/custom-hooks/hook-event-callbacks.md`.
- **A value follows from props or state**: derive it during render, storing a component's own state
  relative to what changed, per
  `docs/wiki/practices/code-quality/react/re-renders/derived-values.md` and
  `docs/wiki/practices/code-quality/react/effects/effect-state-resets.md`.
- **A subtree's state has to reset**: key the subtree to reset it, per
  `docs/wiki/practices/code-quality/react/effects/effect-state-resets.md`.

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

## Where Each Value or Action Belongs

A value or an action belongs where its cause is, and only one cause calls for an effect:

| The value or action                      | Belongs                                             | Rule                                                                            |
| ---------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------- |
| is computed from props or state          | In render                                           | `docs/wiki/practices/code-quality/react/re-renders/derived-values.md`           |
| must reset when a prop changes           | In a `key`, or in state stored relative to the prop | `docs/wiki/practices/code-quality/react/effects/effect-state-resets.md`         |
| happens because an event occurred        | In that event's handler                             | `docs/wiki/practices/code-quality/react/effects/event-side-effects.md`          |
| is the data a route renders              | In the loader                                       | `docs/wiki/practices/code-quality/react/performance/data-fetching-placement.md` |
| tells an ancestor that something changed | Nowhere: the ancestor revalidates or reads the URL  | `docs/wiki/practices/code-quality/react/component-independence.md`              |
| mirrors a system outside React           | In an effect                                        | This rule                                                                       |

## The One Legitimate Effect

- The only legitimate effect synchronizes React with a system outside React: a subscription, a
  timer, an imperative DOM or browser API, or a third-party widget.
- It returns its teardown, per
  `docs/wiki/practices/code-quality/react/effects/effect-subscription-teardown.md`.
- It has no handler at the cause to move into. Where an event handler or an event-source callback
  exists at the point the cause originates, the work moves into it.
