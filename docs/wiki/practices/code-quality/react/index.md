# React

This module sets the conventions governing components: how many there are, what a prop may mean,
where an interaction lives, and what work belongs in render.

## Sections

1. [Boolean Props](./boolean-props.md) — Boolean props select state, never identity, and answer one
   yes-or-no question, never a choice between two options
2. [Capability Seams](./capability-seams.md): Split along frame, data, containment and
   interactivity, in that order, and keep every composite easy to reassemble in JSX
3. [The className Prop](./class-name.md) — Exposed on the root, merged with `cn()`, last-wins; the
   parent owns placement
4. [Class Name Abstractions](./class-name-abstraction.md) — A shared class list becomes a component,
   not a constant; most never leave the markup at all
5. [Component Awareness](./component-awareness.md) — A component's props, docs, identifiers and
   outer spacing describe the component itself, never where a consumer uses it
6. [Component Independence](./component-independence.md) — Minimize the wires; interactions live at
   the leaves
7. [Composition](./composition.md) — Explicit variants over flags, one file per compound part, each
   slot apart from its content; children over render callbacks
8. [Conditional Rendering](./conditional-rendering.md): Conditional rendering uses a ternary, never
   `&&`
9. [Container Coupling](./container-coupling.md) — A primitive is rendered at its component's root
   and the consumer supplies the layout, unless the container is the thing being built
10. [Content Dictionaries](./content-dictionaries.md): A frontend's intlayer copy lives in one root
    dictionary, read by its literal key, under keys named for the text's own words, with only a
    domain's own text in its section, while a UI package keeps each dictionary beside the components
    that read it
11. [Decomposition](./decomposition.md) — Decompose by zones of responsibility; hooks orchestrate,
    components render
12. [Effect Events](./effect-events.md) — A value an effect must not re-run for goes through an
    effect event, which takes the effect's dependency as an argument; React 18 code uses a ref
13. [Enum Props](./enum-props.md): A prop whose values come from a string enum is typed as the enum,
    except on a component a UI package exposes to other workspaces, where it is the enum's template
    literal
14. [Error Boundaries](./error-boundaries.md): A unit that fetches is wrapped in an error boundary
    and Suspense around the same subtree, and an anticipated condition is a rendered state, never a
    thrown error
15. [Loading, Presence and Emptiness](./loading-presence-emptiness.md): Loading, presence and
    emptiness are three independent questions, and the data layer never defaults an unknown value to
    an empty one
16. [Named Imports](./named-imports.md) — React APIs are imported by name; the namespace is never
    used, for values or types
17. [Pending State Members](./pending-state-members.md): State a source has not delivered yet is a
    union member of its own, never a default value of a received member
18. [Prefer Content Text](./prefer-content-text.md): A frontend renders copy into JSX as a
    `ContentText` element, wrapping any other element with `asChild`, and reads the `useContentText`
    string only where a string is required
19. [Prop Funneling](./prop-funneling.md) — Wrappers derive, funnel and never restate
20. [Render Functions Are Components](./render-functions-are-components.md): A function that returns
    a React node is a component declared at module scope and rendered as an element, never a
    function called for its result, whether or not it takes arguments, and a choice of rendering by
    a finite set is a record of components keyed by the set
21. [Renderable Node Checks](./renderable-node-checks.md): Code deciding whether a node renders uses
    `nodeHasRenderableContent`, never a presence or truthiness check; a string is tested for a blank
    and an array for its length, and a component that may render nothing is never tested by its
    caller
22. [Rest Props](./rest-props.md): A component's rest props are named `props`, whatever they feed
23. [Root Props](./root-props.md): Extend the root element's props rather than restating them
24. [Setter Callbacks](./setter-callbacks.md): A callback whose only job is one state-setter call is
    written inline at its single site, or is the setter itself, never a named wrapper passed as a
    prop
25. [One Nested JSX Tree](./single-jsx-tree.md): JSX is never assigned to a variable so two paths
    can render it; the conditional becomes a component that wraps or returns its children
26. [Slot Props](./slot-props.md): A component that styles a slot prop through a separate part wraps
    every node the prop receives in that part, unless it renders nothing or already is the part
27. [State Modeling](./state-modeling.md): One typed state value, never parallel primitives kept in
    sync
28. [Text Formatters Are Components](./text-formatters-are-components.md): A function or constant
    map whose every consumer renders its result into JSX is a component that takes the domain value
    and formats it itself, never a util
29. [Custom Hooks](./custom-hooks/index.md): What a custom hook owes its consumers: the callbacks it
    takes, and the identity and name of each function it returns
30. [Effects](./effects/index.md): An effect is a last resort that only synchronizes with a system
    outside React, and what an effect that stays must do
31. [Performance](./performance/index.md): What a route ships to the browser, and what it serializes
    and shares on the server
32. [Re-renders](./re-renders/index.md): How a component avoids a render that shows nothing new, and
    a remount that rebuilds its state

## Structure

Child modules at this level are `[concern]/`, one per concern whose rules form a set rather than a
single page: rules that only make sense read together, or one subject split into a rule per
construct, so a write is held only on the rule its construct exercises. A single rule about
component structure, props, state or render behavior is a page here, never a directory.

## Content

Every page in this module is authored in this repository.

### What Belongs Here

This module holds the rules about component structure, props, state, interaction ownership, render
behavior, and the copy a component renders.

### What Does Not

Three neighboring subjects have modules of their own:

| Not this                                                | It goes here instead                      |
| ------------------------------------------------------- | ----------------------------------------- |
| General type-system rules                               | [typescript/](../typescript/index.md)     |
| What a component file is named                          | [style/](../style/index.md)               |
| What a route settles before and during its first render | [react-router/](../react-router/index.md) |
