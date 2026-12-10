<!-- Rule-sync: 1c2e399b372e -->

# An Effect Depends on the Narrowest Value It Reads

An effect, a memo or a memoized callback depends on the narrowest value it reads, or on a condition
derived before it, so its work runs again exactly when that work has to happen again.

## Content

React decides when to repeat work by comparing identities. An effect, a memo and a memoized callback
run again when any entry of their dependency array is a different value from the last render, and
the comparison knows nothing about what the work reads. An effect that uses one field of a record is
told to re-run whenever the record is replaced.

So the work runs exactly as often as the value it was handed changes, and the choice of value is the
whole of the control a component has. A value that changes more often than the work needs costs a
repeated subscription or a repeated call into a widget, for a result that is the same as the last.

### What Belongs Here

This page sets which value an effect, a memo and a memoized callback list in their dependency
arrays.

### What Does Not

Three neighboring subjects have pages of their own:

- **The value a render subscribes to**:
  [Render Subscriptions](../re-renders/render-subscriptions.md)
- **A non-primitive default that is new on every render**:
  [Non-Primitive Defaults](../re-renders/non-primitive-defaults.md)
- **Reading a value inside an effect without depending on it**: [Effect Events](../effect-events.md)

## Listing the Member the Body Reads

The dependency array is a claim about what the effect reads, and the claim is only as precise as its
entries. `[item]` claims the effect reads the whole record, so a loader revalidation that returns a
fresh object for the same item tears down and repeats the effect's work, though nothing it used has
changed. `[item.id]` claims what the body actually reads, and the effect re-runs only for a
different item.

```tsx
// Disallowed: the array names the record, so every revalidation closes the presence subscription
// and opens it again for the same item.
const ItemPresence: FC<ItemPresenceProps> = ({ item }) => {
  useEffect(() => subscribeToPresence(item.id), [item]);
  return <PresenceDot itemId={item.id} />;
};

// Correct: the effect reads the id alone, so it re-runs only for a different item.
const ItemPresence: FC<ItemPresenceProps> = ({ item }) => {
  useEffect(() => subscribeToPresence(item.id), [item.id]);
  return <PresenceDot itemId={item.id} />;
};
```

[Hook Callback Stability](../custom-hooks/hook-callback-stability.md) applies the same requirement
to a memoized callback, which depends on a fetcher's stable `submit` rather than on the fetcher,
because the callback's stability belongs with the other guarantees a custom hook makes to consumers
it cannot see.

## Depending on a Derived Condition

The narrowest value an effect reads can be a condition rather than a member. An effect that acts
only when a width crosses a breakpoint, and depends on the width, runs for every pixel of a resize
and repeats a call that changed nothing. Deriving the condition before the effect, and depending on
the derived value, makes the effect run when the condition flips and at no other time.

```tsx
// Disallowed: the effect calls into the player for every pixel the panel is resized by, though the
// layout changes only when the panel crosses the breakpoint.
useEffect(() => {
  player.setControlsLayout(panelWidth < CompactPanelWidth ? 'compact' : 'full');
}, [panelWidth, player]);

// Correct: the layout is derived first, so the effect re-runs only when it changes.
const controlsLayout = panelWidth < CompactPanelWidth ? 'compact' : 'full';
useEffect(() => {
  player.setControlsLayout(controlsLayout);
}, [controlsLayout, player]);
```
