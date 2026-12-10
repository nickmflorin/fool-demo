---
applyTo: '**/*.tsx'
description:
  'A component that cannot render on the server goes in a .client.tsx module, never suppressed at
  each call site'
---

<!-- Generated from .rule-library/code-quality/react/performance/client-only-components.md by `yarn rules:build` — edit the library file, never this one -->

# Put a Component That Cannot Render on the Server in a `.client.tsx` Module

A component that cannot render on the server goes in a `.client.tsx` module, declared once, never
suppressed at each call site.

- **Declare a component that cannot render on the server once, in a `.client.tsx` module.**
- **Never suppress server rendering of such a component at each call site.**
