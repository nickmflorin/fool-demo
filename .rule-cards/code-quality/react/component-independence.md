<!-- Generated from .rule-library/code-quality/react/component-independence.md by `yarn rules:build` — edit the library file, never this one. Rule body: f5113a6007cf -->

# Component Independence

A **wire** is a prop that exists to connect two components rather than to render something. Data
wired down and callbacks wired up are both wires, and the number of them measures how much a
component's parent has to know about it. Minimize them.

The wires run through every level between the route and the panel: `onRetry` and `onComplete` are
declared on the panel, re-declared on the pane wrapping it, and supplied two levels up by the route.

A callback prop is a wire whenever it exists so a child can tell an ancestor something the ancestor
could observe for itself, through the URL, the router's revalidation or the component's own state. A
callback prop is legitimate when it names something happening **inside** the component whose meaning
only the caller knows, such as `onSelect` on a listbox or `onOpenChange` on a dialog.

## App-Level Communication Goes Through the URL
- **Two regions that must agree on a selection, a filter, an open panel or a step agree through the route.**
- **Never use a common ancestor holding state and passing it both ways, or a context spanning the whole application.**
- **Genuinely local state two siblings share moves into a provider**, never into a prop threaded through a parent that does not read it, per `docs/wiki/practices/code-quality/react/composition.md`.

## Interactive Leaves Are Self-Contained
- **A button owns its click, its pending state, the action it calls, and any dialog it opens.**
- **The parent passes identity (an id, a key) and nothing else.**
- **A button can post to a resource route rather than the host page's action**, so any surface renders it without growing an action for it.

## After a Mutation the Server Is the Source of Truth
- **After a mutation, revalidate.**
- **Never thread a refetch callback down to the component that performed the mutation.**
- **A component needing a reload for its own reasons, such as an error notice offering a retry, calls `useRevalidator` itself** rather than accepting an `onRetry`.
- **The one exception is a component in a router-free package such as `@ui/base`, which has no router to call**: it takes its retry as a prop, and the frontend wrapper that renders it owns the revalidator, per `docs/wiki/practices/workspaces/ui/base/router-independence.md`.

## Interactions Live at the Leaves
- **An interaction is isolated within the smallest component that needs it.**
- **A parent existing only to relay an interaction is deleted** rather than kept as a pass-through.
- **A no to either question means the state belongs one level down.**
- **Where two leaves genuinely need the same state, the answer is the URL or a provider**, never a hoist into a parent that does not read it.

## Prefer Repetition Backed by a Deduped Data Layer
- **Two components needing the same record each ask for it**, per `docs/wiki/practices/code-quality/react/decomposition.md`.
- **The deduplication belongs in the data layer**: one loader per route, one fetcher key per resource, one query.
- **Where loader data would reach the leaf that renders it through a component between the route module and the leaf that does not read it, the leaf reads the data through a hook named for it**, and that component passes identity (an id, a key) or nothing.
- **A route module may pass its loader data as a prop to a direct child it alone renders**, because that child is rendered nowhere else; data passed further down, or into a child also rendered elsewhere, is a wire and is read through the hook.
- **The hook wraps one of the router's loader-data hooks**, such as `useRouteLoaderData` with the route's id, and throws when the data is absent, never returning an empty record.
- **Two leaves reading the same loader data each call the hook.**

## Applying the Convention
- **A second callback prop arriving on a component is the signal to look for the wire, not to add the prop.**

Full rule: .rule-library/code-quality/react/component-independence.md
