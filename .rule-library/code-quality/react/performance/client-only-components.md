---
description:
  'A component that cannot render on the server goes in a .client.tsx module, never suppressed at
  each call site'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.server-first', 'architecture.modules']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/performance/client-only-components.md -->

# Put a Component That Cannot Render on the Server in a `.client.tsx` Module

A component that cannot render on the server goes in a `.client.tsx` module, declared once, never
suppressed at each call site.

- **Declare a component that cannot render on the server once, in a `.client.tsx` module.**
- **Never suppress server rendering of such a component at each call site.**
