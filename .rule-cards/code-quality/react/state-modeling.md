<!-- Generated from .rule-library/code-quality/react/state-modeling.md by `yarn rules:build` — edit the library file, never this one. Rule body: 4d252c0a0cc3 -->

# State Modeling

Hold one piece of state per fact, typed so that an inconsistent combination cannot be written.
Several `useState` primitives that describe one fact, and must be updated together to stay
consistent, are one state value declared as several.

The signal is **two setters called from one place**. Where two writes always accompany each other,
the two values are one value:

## Model a Lifecycle as a Discriminated Union
- **Parallel `isUploading`, `error` and `receipt` primitives are one lifecycle declared as three values: model it as a discriminated union on a `status` field, with each payload on the state that owns it.**
- **The render over it dispatches exhaustively**, per `docs/wiki/practices/code-quality/typescript/exhaustiveness.md`.

## Derived Values Are Not State
- **During render, compute each value that other state or props determine, and never store and synchronize it.**

## When Separate Primitives Are Right
- **Independent facts stay independent.**
- **Two values a reader can set without regard to each other (a search term and a sort direction, a zoom level and a pan offset) are two states, and merging them into one object buys nothing while making every write a spread.**
- **The test is whether any combination of their values is meaningless.**
- **If every combination is a state the component can legitimately be in, they are independent; if some combination is one the logic never intends, they are one value.**

## Applying the Convention
- **This rule governs new state and deliberate restructures.**
- **Collapse state that predates it when a change already adds to or rewrites it, a cluster whole rather than half of it.**

Full rule: .rule-library/code-quality/react/state-modeling.md
