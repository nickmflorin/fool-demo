<!-- Generated from .rule-library/code-quality/react-router/loader-waterfalls.md by `yarn rules:build` — edit the library file, never this one. Rule body: 3bcabfad22fa -->

# Loader Waterfalls

This rule owns which region a request may block. The mechanics of running requests together belong
to `docs/wiki/practices/code-quality/async-concurrency.md` (`Promise.all` in a loader).

## A Fetch Gates Only the Content That Renders From It
- **The blocking scope of a request is exactly the subtree behind it.**
- **An `await` above bystander content is misplaced: return the promise unresolved and let a boundary deeper in the tree wait on it.**
- **A promise returned unresolved carries a handler on a branch before the loader's first `await`**, per `docs/wiki/practices/code-quality/async-concurrency.md`.

## Dependent Chains Are Confined to the Smallest Region That Needs Them
- **A chain of two requests, where the second needs the first's result, belongs in the loader of the deepest segment that consumes it, never in an ancestor's.**
- **A chain with no sibling request awaits its hops in sequence**, the case `docs/wiki/practices/code-quality/async-concurrency.md` admits under _Where Sequential Awaits Are Correct_.

## No Client-Side Dependent Query Chains
- **Resolve the dependency in the loader, or collapse the two requests into one query that returns both sides.**
- **Never fetch in a `useEffect` to feed a second fetch.**

## A Link to Another Route Preloads on Intent
- **A link to another route preloads through `<Link prefetch="intent">`, never a hand-written import.**

Full rule: .rule-library/code-quality/react-router/loader-waterfalls.md
