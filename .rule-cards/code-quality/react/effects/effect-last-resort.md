<!-- Generated from .rule-library/code-quality/react/effects/effect-last-resort.md by `yarn rules:build` — edit the library file, never this one. Rule body: dcc694d7a100 -->

# An Effect Is a Last Resort, Never a Workaround for Tree Structure

An effect is a method of last resort, and it is never control flow.

## The Structure Is Fixed Instead of Bridged
- **The state is owned below or beside the component that reads it**: lift the state to the common owner.
- **The consumer sits outside the provider whose value it reads**: move the consumer into the provider's tree.
- **The consumer has to render in another part of the DOM**: render into that part through a portal slot, keeping the React tree.
- **A component has to act when another one's event happens**: the event source exposes an `onX` callback, per `docs/wiki/practices/code-quality/react/custom-hooks/hook-event-callbacks.md`.
- **A value follows from props or state**: derive it during render, storing a component's own state relative to what changed, per `docs/wiki/practices/code-quality/react/re-renders/derived-values.md` and `docs/wiki/practices/code-quality/react/effects/effect-state-resets.md`.
- **A subtree's state has to reset**: key the subtree to reset it, per `docs/wiki/practices/code-quality/react/effects/effect-state-resets.md`.

Full rule: .rule-library/code-quality/react/effects/effect-last-resort.md
