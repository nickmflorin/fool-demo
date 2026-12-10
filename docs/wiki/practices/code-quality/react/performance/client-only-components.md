<!-- Rule-sync: f1925537d87c -->

# Client Only Components

A component that cannot render on the server goes in a .client.tsx module, never suppressed at each
call site.

## Content

A component that genuinely cannot render on the server belongs in a `.client.tsx` module rather than
being suppressed at the call site. Suppressing server rendering costs first paint whenever the
component is above the fold, so it is a property of the component, declared once.

### What Belongs Here

This page sets where a component that cannot render on the server is declared.
