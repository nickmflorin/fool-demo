<!-- Generated from .rule-library/code-quality/react/custom-hooks/hook-event-callbacks.md by `yarn rules:build` — edit the library file, never this one. Rule body: 9f44764afa9c -->

# A Hook Owning an Event Source Offers Its Transitions as Callbacks

A hook that owns an event source (an interval, a subscription, a socket) and computes a transition
from it takes that transition as an `onX` callback parameter, and calls it where the transition is
computed.

- **A consumer never rebuilds the transition by watching a boolean the hook returns in an effect of its own.**
- **Read the callback through `useEffectEvent`, or through a latest-value ref where the hook hands the callback on to another hook.**

Full rule: .rule-library/code-quality/react/custom-hooks/hook-event-callbacks.md
