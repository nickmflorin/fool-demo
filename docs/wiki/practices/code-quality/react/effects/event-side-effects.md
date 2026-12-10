<!-- Rule-sync: 6e9d177cc71c -->

# An Event's Side Effect Is Never Relayed Through State

A side effect an event causes runs in the handler or the callback that receives the event, and it is
never relayed through state to an effect.

## Content

A side effect an event causes (a toast, a telemetry call, a navigation, a request) has an obvious
home: the handler or the callback that receives the event. The event is any event, not only a
user's. A message a subscription delivers, a timer firing and a transition a detector computes each
arrive in a callback, and the callback is where the work goes.

The tempting alternative is a handler that records the event in state and an effect elsewhere that
fires the side effect when that state changes. That builds a chain of event, state, render, effect
and side effect, and every link adds a way to fail:

- **The effect runs one commit late**, after a render that had nothing to do with the side effect.
- **The effect re-runs when any other dependency changes** while the state is still set, and fires
  the side effect again.
- **The trigger disappears from view**: a reader tracing why the toast appeared has to follow the
  state through every component and hook it passes.

The chain is no better when its halves sit in different hooks. It is harder to see, because no
single file shows both ends. Moving the work into the handler is the event-side counterpart of
deriving during render: both replace an effect with the place the value or the action belongs.

### What Belongs Here

This page sets where the side effect of an event runs.

### What Does Not

The neighboring subjects below have pages of their own:

- **A hook that owns an event source and offers its transitions as `onX` callbacks**:
  [Hook Event Callbacks](../custom-hooks/hook-event-callbacks.md)
- **When an effect is warranted at all**: [Effect Last Resort](./effect-last-resort.md)
- **A query an interaction starts, which is no side effect of the event and which no handler
  calls**: [Data Fetching Placement](../performance/data-fetching-placement.md)

## Running the Action Where It Happens

The example is a user action. Modeling the click as a flag consumed by an effect couples the action
to the effect's dependency array, so an unrelated prop changing while the flag is set sends the
request a second time:

```tsx
interface EnrollButtonProps {
  readonly itemId: string;
  readonly theme: Theme;
}

// Disallowed: the handler only sets a flag, and the effect re-runs when `theme` changes,
// re-sending an enrollment that already happened.
const EnrollButton: FC<EnrollButtonProps> = ({ itemId, theme }) => {
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => {
    if (submitted) {
      enrollItem(itemId);
      showToast('Enrolled', theme);
    }
  }, [submitted, theme, itemId]);
  return (
    <button type='button' onClick={() => setSubmitted(true)}>
      Enroll
    </button>
  );
};

// Correct: the action runs in the handler, where it happens, and nothing re-runs it.
const EnrollButton: FC<EnrollButtonProps> = ({ itemId, theme }) => {
  const handleEnroll = () => {
    enrollItem(itemId);
    showToast('Enrolled', theme);
  };
  return (
    <button type='button' onClick={handleEnroll}>
      Enroll
    </button>
  );
};
```

The same chain hides inside a hook that owns an event source and exposes only a derived boolean,
where the consumer rebuilds the transition with an effect that watches it. The hook offering the
transition as a callback is [Hook Event Callbacks](../custom-hooks/hook-event-callbacks.md).
