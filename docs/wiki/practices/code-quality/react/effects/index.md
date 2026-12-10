# Effects

This module sets when a component may use an effect at all, and what an effect that stays must do.

## Sections

1. [An Effect Is a Last Resort](./effect-last-resort.md): An effect only synchronizes React with a
   system outside it, never control flow and never a workaround for where state, props or the tree
   sit, and the structure is fixed instead
2. [State That Resets Is Stored Relative to What Changed](./effect-state-resets.md): State that
   resets when something changes is recorded against that thing, or its subtree is keyed, never
   reset by an effect
3. [An Event's Side Effect Is Never Relayed Through State](./event-side-effects.md): A side effect
   runs in the handler or callback that receives its event, never through state an effect watches
4. [A Subscribing Effect Returns Its Teardown](./effect-subscription-teardown.md): An effect that
   subscribes returns its cleanup, and `useSyncExternalStore` replaces it where render reads the
   value
5. [An Effect Depends on the Narrowest Value It Reads](./effect-dependency-narrowing.md): An effect,
   a memo or a memoized callback lists the member it reads, or a condition derived before it

## Content

The first page decides whether an effect exists at all. The next two name where the work goes
instead of an effect, and the last two govern an effect the first page lets stand.

### What Belongs Here

This module sets the rules whose construct is an effect: whether one may be written, what replaces
it, and how one that stays subscribes and declares its dependencies.

### What Does Not

Three neighboring subjects have pages of their own:

- **A value an effect reads without re-running for it**: [Effect Events](../effect-events.md)
- **What a custom hook owes the consumers that call it**: [Custom Hooks](../custom-hooks/index.md)
- **A render that repeats with nothing to show for it**: [Re-renders](../re-renders/index.md)
