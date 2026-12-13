---
description:
  'Seed and fixture data for anything that renders a collection covers 0, 1, 5, 50 and 500 records'
paths:
  - '**/*seed*.*'
  - '**/*fixture*.*'
  - '**/fixtures/**'
select:
  acts: ['design-document']
  anticipates: ['**/seed/**']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['testing.setup']
  - type: 'hold'
    severity: 'warn'
    when: 'writing seed or fixture data for anything that renders a collection'
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/design/layout-stability/collection-seed-data.md -->

# Collection Seed Data

- **Seed and fixture data covers 0, 1, 5, 50 and 500 records for anything that renders a
  collection**, so a layout that breaks only when a result is empty, long or uneven breaks on the
  machine where the fix is one edit away.
