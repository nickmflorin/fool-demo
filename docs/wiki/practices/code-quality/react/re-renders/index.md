# Re-renders

This module sets how a component avoids a render that shows nothing new, and a render whose state
was rebuilt from scratch.

## Sections

1. [Derive During Render, Never Sync With an Effect](./derived-values.md): A value computed from
   props or state is computed in render, never copied into state by an effect
2. [Memoize Only an Expensive Computation](./memoization-cost.md): `useMemo` wraps a genuinely
   expensive computation, and a cheap expression is computed inline
3. [Set State From Current State With an Updater](./state-updaters.md): A next state that depends on
   the current state is set through the updater form
4. [Initialize Expensive State With a Function](./lazy-state-initializers.md): An initial state that
   is expensive to compute is passed to `useState` as a function
5. [Never Define a Component Inside a Component](./nested-component-declarations.md): A component is
   declared at module scope, never inside another component's body
6. [A Component Subscribes to the Coarsest Value Its Render Needs](./render-subscriptions.md): A
   render subscribes to the fact it branches on, never to the continuous source it is computed from
7. [A Context Publishes Values That Change at Different Rates Apart](./context-change-rates.md): A
   setting fixed for the session and state that changes often are published through separate
   contexts
8. [A Setter Keeps the Current State When a Repeated Message Changes Nothing](./repeating-source-setters.md):
   A setter fed by a repeating source returns the current state from its updater when the message
   changes nothing
9. [A Non-Primitive Default Is a Module-Scope Constant](./non-primitive-defaults.md): An array,
   object or function default in a destructure or a hook parameter is hoisted to module scope
10. [A Value No Render Reads Is Held in a Ref](./ref-held-samples.md): A value sampled often that
    only moves a style is held in a ref and written to the element

## Content

Each page names one construct that makes React render again, or remount, without a change the reader
would see, and the form that removes the extra work.

### What Belongs Here

This module sets the rules about render cost inside a component or a hook: what is computed in
render, what is held in state or a ref, and what identity a value keeps between renders.

### What Does Not

Three neighboring subjects have pages of their own:

- **Whether an effect should exist, and what it depends on**: [Effects](../effects/index.md)
- **The identity a custom hook's returned functions keep**: [Custom Hooks](../custom-hooks/index.md)
- **The bundle, the loader payload and server module state**: [Performance](../performance/index.md)
