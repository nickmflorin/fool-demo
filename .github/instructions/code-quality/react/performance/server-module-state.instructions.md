---
applyTo: '**/*.tsx,**/*.server.ts,**/*.server.mts,**/*.server.cts'
description: 'Request-scoped data is never staged in mutable module-level state on the server'
---

<!-- Generated from .rule-library/code-quality/react/performance/server-module-state.md by `yarn rules:build` — edit the library file, never this one -->

# Never Stage Request Data in Module Scope

Never stage request-scoped data (the current user, the active item, anything derived from the
`request`) in a mutable module-level variable. Every module in the server bundle loads once and is
shared by concurrent requests, so one user's data renders into another user's response.

```typescript
// Disallowed: `activeUser` is process-wide, so a concurrent request overwrites it mid-render and
// one user's goals are returned to another user.
let activeUser: User | null = null;
const loadGoalsForRequest = async (request: Request) => {
  activeUser = await requireUser(request);
  return loadSubscriberGoals(activeUser.id);
};

// Correct: request data stays local to the call that produced it.
const loadGoalsForRequest = async (request: Request) => {
  const user = await requireUser(request);
  return loadSubscriberGoals(user.id);
};
```

- **Server module scope holds only immutable configuration and caches built for cross-request
  reuse.** Such a cache is keyed so no request reads another's entries. Module scope never holds
  mutable state one request writes and another could read.
- Module-level request state has no lint rule behind it.
- **Never read a passing lint run as evidence that server code satisfies this rule.**
