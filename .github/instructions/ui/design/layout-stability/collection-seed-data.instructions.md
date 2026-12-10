---
applyTo: '**/*seed*.*,**/*fixture*.*,**/seed/**,**/fixtures/**'
description:
  'Seed and fixture data for anything that renders a collection covers 0, 1, 5, 50 and 500 records'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/ui/design/layout-stability/collection-seed-data.md by `yarn rules:build` — edit the library file, never this one -->

# Collection Seed Data

- **Seed and fixture data covers 0, 1, 5, 50 and 500 records for anything that renders a
  collection**, so a layout that breaks only when a result is empty, long or uneven breaks on the
  machine where the fix is one edit away.
