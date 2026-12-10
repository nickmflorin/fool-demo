<!-- Generated from .rule-library/code-quality/react/effect-events.md by `yarn rules:build` — edit the library file, never this one. Rule body: cfe669a7c66e -->

# Effect Events

An effect re-runs when a value in its dependency array changes. A value the effect reads and must
not re-run for (a callback prop, a logger, a status) is read through a function wrapped in
`useEffectEvent`:

- **Never list such a value in the dependency array.**
- **Never drop it from the array behind a disable directive.**

## The Dependency Is an Argument
- **A function wrapped in `useEffectEvent` takes the value its effect depends on as a parameter.**
- **The effect calls it with that value, and its dependency array lists that value and nothing else.**
- **The event never reads the dependency from the render it closed over.**
- **What the event reads from the render and the effect does not depend on (a logger, a status, a callback prop) stays in the closure.**
- **Name the parameter for what it is, never the name of the value in the enclosing scope: `presentedError` beside `error`.**

## Where an Effect Event May Be Called
- **An effect event is called only from inside an effect or another effect event, never from a render or an event handler, and it is never listed in a dependency array, passed to a child or returned from a hook.**

## React 18 Code Reads the Latest Value Through a Ref
- **The ref is written in an effect that depends on the value, and the effect reading it does not list the value.**
- **The ref is never written during render.**
- **Outside React 18, a latest-value ref is the form only for a reader an effect event may not be: a callback handed to another hook or to a child, or one published through context.**
- **A reader that is an effect in the same component or hook uses `useEffectEvent`.**

## A Module Using Effect Events Requires React 19.2
- **A package that uses `useEffectEvent` declares `react` at `>=19.2` in its peer dependencies.**
- **A package whose peer range deliberately admits React 18, as `@ui/base`'s does, keeps that range instead**, and which modules may call `useEffectEvent` is `docs/wiki/practices/workspaces/ui/base/react-versions.md`.

Full rule: .rule-library/code-quality/react/effect-events.md
