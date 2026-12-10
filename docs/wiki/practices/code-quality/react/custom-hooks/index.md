# Custom Hooks

This module sets what a custom hook owes the consumers that call it, how it reports its own events,
how the functions it hands back behave and are named, and how a consumer binds what a hook returns.

## Sections

1. [A Hook Owning an Event Source Offers Its Transitions as Callbacks](./hook-event-callbacks.md): A
   hook that owns an interval, a subscription or a socket takes its transitions as `onX` callback
   parameters, read through `useEffectEvent` or a latest-value ref
2. [Callbacks Returned From a Custom Hook Are Memoized](./hook-callback-stability.md): Every
   function a custom hook returns keeps its identity across renders, and a container of several is
   memoized with them
3. [A Returned Callback Is Named for What It Does](./hook-callback-naming.md): A function a hook
   returns or a context publishes is named with a verb, never `onX`
4. [A Hook's Result Is Bound Before It Is Used](./hook-result-binding.md): A hook call's result is
   bound to a variable and used through that name, never consumed inline inside another expression

## Content

A consumer cannot see inside the hook it calls, so each page sets one guarantee the hook makes at
its boundary.

### What Belongs Here

This module sets the contract between a custom hook and its callers: the callbacks it takes, the
identity and the name of each function it returns, and where a caller's hook call sits.

### What Does Not

Two neighboring subjects have pages of their own:

- **Whether the hook's own effect should exist**: [Effects](../effects/index.md)
- **Which file a hook is declared in**: [Hook Files](../../code-organization/hooks/hook-files.md)
