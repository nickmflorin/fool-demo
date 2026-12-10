<!-- Generated from .rule-library/code-quality/react/effects/event-side-effects.md by `yarn rules:build` — edit the library file, never this one. Rule body: 6e9d177cc71c -->

# An Event's Side Effect Is Never Relayed Through State

A side effect an event causes (a toast, a telemetry call, a navigation, a request) runs in the
handler or the callback that receives the event.

- **Treat any event alike: a user action, a message a subscription delivers, a timer firing, or a transition a detector computes.**
- **Never set state in a handler so that an effect fires the side effect.**
- **Never let an effect fire a side effect from state a handler set.**
- **Offer a hook's event-source transitions as `onX` callbacks, so that no consumer watches a boolean for them.**
- **A query an interaction starts is not such a side effect, and no handler calls it.**

Full rule: .rule-library/code-quality/react/effects/event-side-effects.md
