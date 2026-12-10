<!-- Rule-sync: 334be5ba38c0 -->

# A Setter Keeps the Current State When a Repeated Message Changes Nothing

A setter fed by a source that repeats its message returns the current state when the message changes
nothing.

## Content

A source that repeats its message (a heartbeat, a status broadcast every few seconds, a poll) hands
the handler the same content again and again. React skips a render only when the new state is the
same value as the old one, and an object built from each message is a new value however equal its
fields are, so the component renders once per message to draw what it already shows. The updater
form sees the current state, and returning it unchanged when the message adds nothing is what lets
React skip the render.

This is the state-side half of
[A Component Subscribes to the Coarsest Value Its Render Needs](./render-subscriptions.md): the
component re-renders only when the fact it draws changes.

```tsx
interface StatusMessage {
  readonly reason: string;
  readonly status: Status;
}

// Disallowed: each repeated message sets a new object, so the component re-renders for every
// message, whether or not the status changed.
const handleStatusMessage = (message: StatusMessage) => {
  setStatus({ reason: message.reason, status: message.status });
};

// Correct: the updater returns the current value when the message changes nothing, so React skips
// the render.
const handleStatusMessage = (message: StatusMessage) => {
  setStatus(curr =>
    curr?.status === message.status && curr.reason === message.reason
      ? curr
      : { reason: message.reason, status: message.status },
  );
};
```

### What Belongs Here

This page sets what a setter fed by a repeating source does when a message carries nothing new.

### What Does Not

Two neighboring subjects have pages of their own:

- **When the next state is computed from the current one, and why the updater form is used**:
  [State Updaters](./state-updaters.md)
- **Which value a component's render subscribes to**:
  [A Component Subscribes to the Coarsest Value Its Render Needs](./render-subscriptions.md)
