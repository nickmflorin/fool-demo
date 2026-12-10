<!-- Rule-sync: 758434ecf80a -->

# Server Module State

Request-scoped data is never staged in mutable module-level state on the server.

## Content

The server bundle loads each module once and serves every request from that one copy, so a mutable
module-level variable is process-wide shared memory. Staging request-scoped data there (the current
user, the active item, anything derived from the `request`) works perfectly in local testing, where
requests arrive one at a time, and fails under production concurrency: two overlapping requests race
on the variable, and one user's data renders into another user's response. That failure mode is a
data leak, not a slowdown, which is why this rule sits with the server boundary rather than with
re-renders.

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

Module scope on the server still has legitimate uses: immutable configuration read at startup, and
caches deliberately designed for cross-request reuse and keyed so requests cannot see each other's
entries. The line is mutability plus request-derivation: anything one request writes and another
could read.

No lint rule sits behind module-level request state, so it is a review obligation. Do not read a
passing lint run as evidence that server code satisfies it.

### What Belongs Here

This page sets what server module scope may hold and why request-derived mutable state never belongs
there.
