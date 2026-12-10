<!-- Rule-sync: 837175bb7be3 -->

# Loader Payloads

A loader returns the fields its route renders, never a whole record.

## Content

A route's loader runs on the server, and what it returns is shipped to the browser, so the loader is
where server data and client rendering meet. Its return value is serialized into the SSR payload and
shipped on every navigation. Returning a whole record to a route that renders three fields makes the
user download the rest, including fields that should never have left the server.

```typescript
// Disallowed: the full record, including internal fields the route never reads, is serialized.
return { item };

// Correct: only what the route renders crosses the boundary.
return { item: { id: item.id, name: item.name, title: item.title } };
```

No lint rule sits behind the serialization boundary, so it is a review obligation. Do not read a
passing lint run as evidence that a loader satisfies it.

### What Belongs Here

This page sets which fields a loader returns and why the linter cannot vouch for them.
