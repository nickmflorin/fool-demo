---
description: 'A sweep of the failure paths, which nothing but a review reads'
paths:
  - '**/*.<typescript>'
select: {}
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.errors']
    severity:
      - when: ['**/*.ts', '**/*.tsx']
        min: 'fix'
        max: 'blocking'
    grounded-in:
      - 'docs/wiki/practices/code-quality/style/lookup-misses.md'
      - 'docs/wiki/practices/code-quality/react-router/error-boundaries.md'
      - 'docs/wiki/practices/code-quality/typescript/type-coercion.md'
sources:
  - url: https://developer.mozilla.org/en-US/docs/Web/API/Window/fetch
    look-for: which failures reject the promise and which arrive as a non-ok response
---

# Sweep the Failure Paths, Because Nothing Else Reads Them

Every run and test exercises the success path, so a review is the only place most failure paths are
inspected. Enumerate the places something can fail and rule on each explicitly:

```bash
git show <ref>:<file> | rg -n 'await |\.catch\(|catch\s*\(|catch\s*\{|\?\?|\.get\(|\.find\(|!\.'
```

Three questions per site, in order. Most findings come from the second.

1. **What can fail here?** A rejected promise, a non-ok response, a query returning nothing, a parse
   throwing, a lookup missing.
2. **What does the code do when it does?** Follow the value. The defect is almost never a missing
   `try`; it is a `catch` that produces a shape indistinguishable from success.
3. **Who finds out?** A user sees a state, an operator sees a log line, or nobody does. "Nobody" is
   a finding whenever the failure changes what the caller gets.

## The Shapes Worth Looking For

**A catch that swallows.** An empty `catch {}`, or one that discards the error and returns a
default, leaves the caller unable to tell "worked, nothing there" from "broke". Where the fallback
is right, `lookup-misses.md`'s third row applies: say so at the site.

```typescript
// Disallowed: a failed request and an empty roster produce the same value, and nothing is logged.
try {
  return await loadRoster(request);
} catch {
  return [];
}

// Correct: the failure is logged and the fallback is stated at the site.
try {
  return await loadRoster(request);
} catch (error) {
  logger.warn('The roster could not be loaded, rendering the empty roster', { error });
  return [];
}
```

**`?? []` or `?? {}` at a data boundary.** `react/loading-presence-emptiness.md` names it:
coalescing at the boundary erases "never arrived" versus "arrived with nothing", so every consumer
renders the empty state for a failure. The coalescing is correct only once the unknown case is
handled above it.

**A response read without checking `res.ok`.** `fetch` rejects only on network failure.
`type-coercion.md` carries the full sequence (status, a guarded parse, then validation), and
skipping any of the three is a finding.

**A lookup whose miss is filtered away.** A `.map(id => byId.get(id))` followed by a `filter` that
drops `undefined` shrinks the result silently. `lookup-misses.md` decides which of throw, warn or
fall back applies, from the strength of the guarantee behind the ids.

**A thrown value that is not an `Error`.** `catch (error)` binds `unknown`; reading `error.message`
without narrowing is the coercion `type-coercion.md` covers.

**An expected condition thrown as an error.** `error-boundaries.md`'s table is the authority: no
records matching a filter is an empty state, a missing record is a 404, and only a broken contract
throws.

## Rating

A finding is `blocking` where the swallowed failure lets wrong data reach something that acts on it,
or where the user is shown success for an operation that did not happen. Every other finding above
is `fix` and never a nit, because a rare failure does not shrink the check that was skipped.

There is **no finding** where the fallback is deliberate, the absence carries no information, and
the code says so (the third row of `lookup-misses.md`).

## What Not to Raise

Do not raise a missing `try`/`catch` around code that cannot throw. Trace the call first: a
synchronous pure function has no failure path, and a finding a reviewer could not have traced is the
pattern-matching the reachable-harm rule exists to prevent.
