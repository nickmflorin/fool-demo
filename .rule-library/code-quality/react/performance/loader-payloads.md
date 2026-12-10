---
description: 'A loader returns the fields its route renders, never a whole record'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['performance.network', 'security.exposure']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/performance/loader-payloads.md -->

# Serialize the Minimum

A loader returns the fields the route renders, never a whole record: its return value is serialized
into the SSR payload on every navigation, internal fields included.

```typescript
// Disallowed: the full record, including internal fields the route never reads, is serialized.
return { item };

// Correct: only what the route renders crosses the boundary.
return { item: { id: item.id, name: item.name, title: item.title } };
```

- **Return from a loader only the fields the route renders, never a whole record.**
- The serialization boundary has no lint rule behind it.
- **Never read a passing lint run as evidence that a loader satisfies the serialization boundary.**
